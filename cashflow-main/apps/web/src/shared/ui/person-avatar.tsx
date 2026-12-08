import { initials } from "@/shared/lib/initials";
import { Avatar, AvatarFallback, AvatarImage } from "@/shared/ui/avatar";
import type { ComponentProps } from "react";

export function PersonAvatar({
  name,
  src,
  ...props
}: { name: string; src?: string | null } & ComponentProps<typeof Avatar>) {
  return (
    <Avatar {...props}>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}
