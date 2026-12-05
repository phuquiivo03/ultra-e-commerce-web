import type { ImgHTMLAttributes } from "react";
export default function Image({
  fill: _fill,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }) {
  void _fill;
  // Browser harness only: exercise the actual fallback/error handling without a Next image optimizer.
  // eslint-disable-next-line @next/next/no-img-element
  return <img {...props} alt={props.alt ?? ""} />;
}
