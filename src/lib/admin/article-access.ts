import "server-only";
import { forbidden } from "next/navigation";
import {
  AuthorizationError,
  requireAdminAccess,
  requireAdminPage,
} from "@/lib/auth/authorization";

async function canManageArticles(
  client: Awaited<ReturnType<typeof requireAdminAccess>>["client"],
) {
  const { data, error } = await client.rpc("has_permission", {
    p_permission: "articles.manage",
  });
  if (error) throw new Error("Không thể kiểm tra quyền soạn bài viết.");
  return data === true;
}

export async function requireArticlePage() {
  const { client } = await requireAdminPage();
  if (!(await canManageArticles(client))) forbidden();
}

export async function requireArticleAccess() {
  const { client } = await requireAdminAccess();
  if (!(await canManageArticles(client))) throw new AuthorizationError(403);
}
