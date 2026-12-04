import Image from "next/image";

export type AvatarProps = {
  name: string;
  photoUrl?: string | null;
  size?: "sm" | "md" | "lg";
  className?: string;
};

export function Avatar({ name, photoUrl, size = "md", className = "" }: AvatarProps) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toLocaleUpperCase() ?? "").join("") || "?";
  return (
    <span className={["rl-avatar", "rl-avatar--" + size, className].filter(Boolean).join(" ")} aria-hidden="true">
      {photoUrl ? <Image unoptimized src={photoUrl} alt="" width={64} height={64} /> : initials}
    </span>
  );
}
