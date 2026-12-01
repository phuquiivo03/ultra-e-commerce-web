import Link from "next/link";
import { Icon } from "@/components/ui/icon";

export function Brand() {
  return <Link className="brand" href="/" aria-label="MạchMở — Trang chủ">
    <span className="brand__mark"><Icon name="cpu" size={25} strokeWidth={1.7} /></span>
    <span className="brand__copy"><strong>Mạch<span>Ultra</span></strong><small>LINH KIỆN & ROBOTICS</small></span>
  </Link>;
}
