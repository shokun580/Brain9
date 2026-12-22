import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "@/shared/ui";

/** Shown while the staff sign-in screen checks whether the visitor is signed in. */
export function StaffAuthSkeleton() {
  return (
    <SkeletonRegion label="กำลังโหลด">
      <div className="flex flex-col gap-5">
        <SkeletonLine width="sm" text="heading" />
        <SkeletonBlock shape="control" />
        <SkeletonBlock shape="control" />
        <SkeletonBlock shape="control" />
      </div>
    </SkeletonRegion>
  );
}
