import type { NextRequest } from "next/server";
import {
  articleCollections,
  parseBlogFilters,
  type ArticleCollection,
} from "@/lib/blog/model";
import { getBlogArticle, getBlogList } from "./queries";

export async function readBlogList(
  request: NextRequest,
  collection: ArticleCollection,
) {
  const { item } = articleCollections[collection];
  const params = request.nextUrl.searchParams;
  try {
    return Response.json(
      await getBlogList(
        parseBlogFilters(params.get("type"), params.get("page"), collection),
        collection,
      ),
    );
  } catch (error) {
    console.error("Public content list failed", { collection, error });
    return Response.json(
      { error: `Không thể tải danh sách ${item}.` },
      { status: 503 },
    );
  }
}

export async function readBlogArticle(
  params: Promise<{ slug: string }>,
  collection: ArticleCollection,
) {
  const { item } = articleCollections[collection];
  try {
    const article = await getBlogArticle((await params).slug, collection);
    return article
      ? Response.json(article)
      : Response.json({ error: `Không tìm thấy ${item}.` }, { status: 404 });
  } catch (error) {
    console.error("Public content detail failed", { collection, error });
    return Response.json({ error: `Không thể tải ${item}.` }, { status: 503 });
  }
}
