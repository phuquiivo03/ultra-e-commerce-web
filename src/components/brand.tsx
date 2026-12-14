import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import Image from "next/image";

export function Brand() {
  return <Link className="brand" href="/" aria-label="VOLT Store — Trang chủ">
    <Image
      src="/logo.svg"
      alt="VOLT Store"
      width={360}
      height={240}
      style={{ width: '120px', height: 'auto' }}
    />
  </Link>;
}
