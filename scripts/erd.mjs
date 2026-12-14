// Writes docs/erd.md from prisma/schema/*.prisma and the migration SQL.
// Run it after every schema change:  node scripts/erd.mjs
//
// The diagrams are generated, not drawn, so they cannot drift from the schema as long as
// this is re-run. Prisma cannot express partial unique indexes, so those are read from
// the migrations instead.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const schemaDir = join(root, "prisma/schema");
const migrationsDir = join(root, "prisma/migrations");

// centers.prisma belongs to the identity lane (see docs/ownership.md).
const LANES = [
  {
    id: "identity",
    files: ["identity", "centers"],
    about:
      "Users, login, PDPA consent, data-subject requests, the audit trail, centers and center devices.",
  },
  {
    id: "booking",
    files: ["booking"],
    about: "Weekly schedule templates, concrete time slots and seat bookings.",
  },
  {
    id: "content",
    files: ["content"],
    about: "Courses, exercises and patterns (one pattern is one item on the 3x3 grid).",
  },
  {
    id: "engine",
    files: ["engine"],
    about: "What happened when a user played: session, item result, each attempt.",
  },
  {
    id: "analytics",
    files: ["analytics"],
    about: "Data derived from results: session summaries, levels, trend, recommendations.",
  },
];

// A foreign key to `users` that records who did something. The overview leaves these
// lines out: sixteen more lines into `users` make it unreadable.
const ACTOR_COLUMN =
  /^(actor_id|(created|updated|registered|approved|revoked|cancelled|published|handled|recorded)_by_id)$/;

const DB_TYPES = {
  Uuid: () => "uuid",
  VarChar: (arg) => `varchar(${arg})`,
  Char: (arg) => `char(${arg})`,
  Text: () => "text",
  Timestamptz: () => "timestamptz",
  Date: () => "date",
  SmallInt: () => "smallint",
  // Mermaid does not accept a comma in a type, so the precision is left out.
  Decimal: () => "numeric",
};
const PRISMA_TYPES = { String: "text", Int: "int", Boolean: "boolean", Json: "jsonb" };

function parseSchema() {
  const enums = new Set();
  const models = [];
  for (const file of readdirSync(schemaDir).filter((name) => name.endsWith(".prisma"))) {
    const source = readFileSync(join(schemaDir, file), "utf8");
    for (const match of source.matchAll(/^enum\s+(\w+)\s*\{/gm)) enums.add(match[1]);
    for (const match of source.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
      const model = { name: match[1], file: file.replace(".prisma", ""), table: "", fields: [] };
      for (const raw of match[2].split("\n")) {
        const line = raw.trim();
        if (line.startsWith("@@map")) model.table = line.match(/"([^"]+)"/)[1];
        if (!line || line.startsWith("//") || line.startsWith("@@")) continue;
        const field = line.match(/^(\w+)\s+(\w+)(\[\]|\?)?\s*(.*)$/);
        if (!field) continue;
        model.fields.push({
          name: field[1],
          type: field[2],
          list: field[3] === "[]",
          optional: field[3] === "?",
          attributes: field[4],
        });
      }
      if (!model.table) throw new Error(`${model.name} has no @@map`);
      models.push(model);
    }
  }
  return { enums, models };
}

function columnType(field, enums) {
  if (enums.has(field.type)) return field.type;
  const native = field.attributes.match(/@db\.(\w+)(?:\(([^)]*)\))?/);
  const type = native ? DB_TYPES[native[1]]?.(native[2]) : PRISMA_TYPES[field.type];
  if (!type) throw new Error(`No column type for "${field.type} ${field.attributes}"`);
  return field.list ? `${type}[]` : type;
}

function columnName(field) {
  return field.attributes.match(/@map\("([^"]+)"\)/)?.[1] ?? field.name;
}

function buildModel() {
  const { enums, models } = parseSchema();
  const byName = new Map(models.map((model) => [model.name, model]));
  const tables = [];
  const relations = [];

  for (const model of models) {
    const lane = LANES.find((entry) => entry.files.includes(model.file));
    if (!lane) throw new Error(`${model.file}.prisma is not listed in LANES`);
    const scalars = model.fields.filter((field) => !byName.has(field.type));
    const columns = scalars.map((field) => ({
      field: field.name,
      name: columnName(field),
      type: columnType(field, enums),
      primaryKey: /@id\b/.test(field.attributes),
      unique: /@unique\b/.test(field.attributes),
      foreignKey: false,
    }));

    for (const field of model.fields) {
      const link = field.attributes.match(/fields:\s*\[(\w+)\],\s*references:\s*\[(\w+)\]/);
      if (!byName.has(field.type) || !link) continue; // the back-relation side has no column
      const column = columns.find((entry) => entry.field === link[1]);
      const parent = byName.get(field.type);
      column.foreignKey = true;
      relations.push({
        child: model.table,
        column: column.name,
        parent: parent.table,
        optional: field.optional,
        oneToOne: column.primaryKey || column.unique,
        actor: parent.table === "users" && ACTOR_COLUMN.test(column.name),
      });
    }
    tables.push({ name: model.table, lane: lane.id, columns });
  }
  return { tables, relations };
}

// The unique indexes that exist after every migration has run, in order.
function uniqueIndexes() {
  const indexes = new Map();
  const folders = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const folder of folders) {
    const sql = readFileSync(join(migrationsDir, folder, "migration.sql"), "utf8");
    for (const statement of sql.split(";")) {
      const dropped = statement.match(/DROP INDEX\s+"(\w+)"/);
      if (dropped) indexes.delete(dropped[1]);
      const created = statement.match(
        /CREATE UNIQUE INDEX\s+"(\w+)"\s+ON\s+"(\w+)"\s*\(([^)]*)\)(?:\s+WHERE\s+([\s\S]*))?/,
      );
      if (!created) continue;
      indexes.set(created[1], {
        name: created[1],
        table: created[2],
        columns: created[3].split(",").map((part) => part.trim().replaceAll('"', "")),
        where: created[4]?.replace(/\s+/g, " ").replaceAll('"', "").trim() ?? null,
      });
    }
  }
  return [...indexes.values()];
}

function entity(table, detail) {
  const shown = table.columns.filter(
    (column) => detail === "all" || column.primaryKey || (detail === "keys" && column.foreignKey),
  );
  const rows = shown.map((column) => {
    const keys = [
      column.primaryKey ? "PK" : "",
      column.foreignKey ? "FK" : "",
      column.unique && !column.primaryKey ? "UK" : "",
    ].filter(Boolean);
    return `        ${column.type} ${column.name}${keys.length ? ` ${keys.join(", ")}` : ""}`;
  });
  return [`    ${table.name} {`, ...rows, "    }"];
}

// Several foreign keys between the same two tables with the same cardinality share a line.
function relationLines(relations) {
  const lines = new Map();
  for (const relation of relations) {
    const key = [relation.parent, relation.child, relation.optional, relation.oneToOne].join("|");
    if (!lines.has(key)) lines.set(key, { ...relation, columns: [] });
    lines.get(key).columns.push(relation.column);
  }
  return [...lines.values()].map((line) => {
    const parentEnd = line.optional ? "|o" : "||";
    const childEnd = line.oneToOne ? "o|" : "o{";
    return `    ${line.parent} ${parentEnd}--${childEnd} ${line.child} : "${line.columns.join(", ")}"`;
  });
}

function diagram(entities, relations) {
  return ["```mermaid", "erDiagram", ...entities.flat(), ...relationLines(relations), "```"];
}

function render() {
  const { tables, relations } = buildModel();
  const indexes = uniqueIndexes();
  for (const index of indexes) {
    const table = tables.find((entry) => entry.name === index.table);
    if (!table) throw new Error(`Index ${index.name} is on an unknown table`);
    const column = table.columns.find((entry) => entry.name === index.columns[0]);
    if (index.columns.length === 1 && column) column.unique = true;
  }

  const columnCount = tables.reduce((total, table) => total + table.columns.length, 0);
  const ledgers = tables.filter(
    (table) => !table.columns.some((column) => column.name === "deleted_at"),
  );
  const actors = relations.filter((relation) => relation.actor);
  const partial = indexes.filter((index) => index.where);
  const code = (text) => `\`${text}\``;

  const out = [
    "# Entity-relationship diagrams",
    "",
    "<!-- Generated by `node scripts/erd.mjs`. Do not edit by hand: change the schema, then run the script again. -->",
    "",
    "Every table, column and foreign key of the database, generated from",
    "`prisma/schema/*.prisma` and `prisma/migrations/`. What each table is for, and the rules",
    "the diagrams cannot show, are in [`database.md`](database.md).",
    "",
    `- ${tables.length} tables, ${columnCount} columns, ${relations.length} foreign keys.`,
    `- ${tables.length - ledgers.length} tables carry ${code("deleted_at")}. The ${ledgers.length} append-only ledgers do not:`,
    `  ${ledgers.map((table) => code(table.name)).join(", ")}.`,
    "",
    "## How to read the diagrams",
    "",
    "- `A ||--o{ B`: every row of B points at exactly one row of A (the foreign key is",
    "  required); a row of A has any number of rows of B.",
    "- `A |o--o{ B`: a row of B may point at a row of A (the foreign key is nullable).",
    "- `A ||--o| B`: one to one. A row of A has at most one row of B.",
    "- The text on a line is the foreign-key column in the child table. Several names on one",
    "  line are several foreign keys between the same two tables.",
    "- `PK` primary key, `FK` foreign key, `UK` unique on that single column. Unique rules over",
    "  several columns are listed at the end.",
    "- A type in `PascalCase` is a PostgreSQL enum of that name.",
    "",
    "## Overview",
    "",
    `All ${tables.length} tables with their key columns only, and the ${relations.length - actors.length} foreign keys that give the`,
    "database its structure.",
    "",
    ...diagram(
      tables.map((table) => entity(table, "keys")),
      relations.filter((relation) => !relation.actor),
    ),
    "",
    `The overview leaves out the lines of ${actors.length} foreign keys that point at ${code("users.id")} to record`,
    "who did something. Their columns are still in the boxes, and the lines are in the diagram",
    "of each lane below:",
    "",
    ...actors.map((relation) => `- ${code(`${relation.child}.${relation.column}`)}`),
  ];

  for (const lane of LANES) {
    const own = tables.filter((table) => table.lane === lane.id);
    const ownNames = new Set(own.map((table) => table.name));
    const outgoing = relations.filter((relation) => ownNames.has(relation.child));
    const others = [...new Set(outgoing.map((relation) => relation.parent))]
      .filter((name) => !ownNames.has(name))
      .map((name) => tables.find((table) => table.name === name));
    out.push(
      "",
      `## ${lane.id}`,
      "",
      `${lane.about} Schema: ${lane.files.map((file) => code(`${file}.prisma`)).join(", ")}.`,
      "",
      `Every column of the lane's ${own.length} tables and their ${outgoing.length} foreign keys. A table of another`,
      "lane appears with its `id` only.",
      "",
      ...diagram(
        [
          ...own.map((table) => entity(table, "all")),
          ...others.map((table) => entity(table, "id")),
        ],
        outgoing,
      ),
    );
  }

  out.push(
    "",
    "## Unique rules over several columns or live rows",
    "",
    "Hand-written in the migration SQL as partial indexes, so they are not in the Prisma",
    "schema:",
    "",
    ...partial.map(
      (index) =>
        `- ${code(index.table)} (${index.columns.map(code).join(", ")}) where ${code(index.where)}`,
    ),
    "",
    "Plain unique indexes over several columns:",
    "",
    ...indexes
      .filter((index) => !index.where && index.columns.length > 1)
      .map((index) => `- ${code(index.table)} (${index.columns.map(code).join(", ")})`),
    "",
  );
  return out.join("\n");
}

const target = join(root, "docs/erd.md");
writeFileSync(target, render());
console.log(`Wrote ${target}`);
