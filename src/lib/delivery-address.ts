import provinces from "../../public/data/locations/provinces.json";
import { shippingRegion } from "./locations";

export function deliveryProvinceName(region: string): string | undefined {
  return provinces.find((item) => shippingRegion(item, [region]) !== undefined)?.name;
}

export function formatDeliveryAddress(address: string): string {
  const separator = address.lastIndexOf(",");
  if (separator < 0) return address;
  const region = address.slice(separator + 1).trim();
  const provinceName = deliveryProvinceName(region);
  return provinceName ? `${address.slice(0, separator)}, ${provinceName}` : address;
}
