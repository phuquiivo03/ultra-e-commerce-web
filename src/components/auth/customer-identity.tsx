import { Icon } from "@/components/ui/icon";

export type CustomerDisplay = { name: string; avatar: string | null; email: string; complete: boolean };
export function CustomerAvatar({ name, avatar }: Pick<CustomerDisplay, "name" | "avatar">) {
  return <span className="customer-avatar" aria-hidden="true">{avatar
    // Google metadata is restricted to HTTPS Google image hosts on the server.
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={avatar} width={40} height={40} alt="" referrerPolicy="no-referrer" />
    : name.trim().split(/\s+/).slice(-2).map(part => part[0]).join("").toLocaleUpperCase("vi") || <Icon name="user" />}</span>;
}
export function CustomerIdentity({ customer }: { customer: CustomerDisplay }) {
  return <div className="customer-identity"><CustomerAvatar {...customer} /><div>
    <strong>{customer.name}</strong><span className="customer-email">{customer.email}</span>
    <small className="auth-success"><Icon name="check" size={14} /> Đã đăng nhập thành công</small>
  </div></div>;
}
