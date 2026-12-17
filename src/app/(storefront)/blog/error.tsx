"use client";

import { BlogError } from "@/components/blog/blog-error";

export default function Error({ retry }: { retry: () => void }) {
  return <BlogError retry={retry} collection="articles" />;
}
