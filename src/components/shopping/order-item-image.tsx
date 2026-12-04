"use client";

import { useState } from "react";
import Image from "next/image";
import { Icon } from "@/components/ui/icon";

export function OrderItemImage({ src, alt }: { src?: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  return src && !failed ? (
    <span className="order-item-image">
      <Image
        src={src}
        alt={alt}
        fill
        sizes="76px"
        onError={() => setFailed(true)}
      />
    </span>
  ) : (
    <span
      className="order-item-image order-item-image--empty"
      aria-hidden="true"
    >
      <Icon name="box" size={24} />
    </span>
  );
}
