import { requireUser } from "../server/current-user";

/** The signed-in person's name on /profile. Authorizes itself: a signed-out visitor goes to /login. */
export async function ProfileName() {
  const user = await requireUser();
  return (
    <>
      <p className="text-small text-fg-muted">ชื่อและนามสกุล</p>
      <p className="text-heading font-bold text-fg">
        {user.firstName} {user.lastName}
      </p>
    </>
  );
}
