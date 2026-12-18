import provinces from "../../public/data/locations/provinces.json";
import { shippingRegion } from "./locations";

export function formatDeliveryAddress(address: string): string {
  const separator = address.lastIndexOf(",");
  if (separator < 0) return address;
  const region = address.slice(separator + 1).trim();
  const province = provinces.find(
    (item) => shippingRegion(item, [region]) !== undefined,
  );
  return province ? `${address.slice(0, separator)}, ${province.name}` : address;
}
