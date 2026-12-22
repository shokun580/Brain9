import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "@/shared/ui";

/** Shown while a sign-in or sign-up screen checks whether the visitor is signed in. */
export function ElderAuthSkeleton() {
  return (
    <SkeletonRegion label="กำลังโหลด">
      <div className="flex flex-col gap-4">
        <SkeletonLine width="md" text="heading" />
        <SkeletonLine width="lg" />
        <SkeletonBlock shape="control" />
      </div>
    </SkeletonRegion>
  );
}
