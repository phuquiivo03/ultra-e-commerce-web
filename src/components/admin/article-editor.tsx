"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import {
  BackgroundColor,
  Color,
  TextStyle,
} from "@tiptap/extension-text-style";
import { ArrowLeft, ArrowUpRight, ImagePlus, Save } from "lucide-react";
import {
  articleContentMaxBytes,
  articleCoverMaxBytes,
  articleCoverTypes,
  articleSlug,
  articleSlugPattern,
  type ArticleDraft,
} from "@/lib/admin/articles";
import { articleTypes, isArticleLink } from "@/lib/articles/model";
import { blogArticlePath } from "@/lib/blog/model";
import { ArticleImage } from "./article-image";
import { ArticleToolbar } from "./article-toolbar";

const extensions = [
  StarterKit.configure({
    link: { openOnClick: false, autolink: false, isAllowedUri: isArticleLink },
  }),
  TextStyle,
  Color,
  BackgroundColor,
  ArticleImage,
];

export function ArticleEditor({ initial }: { initial?: ArticleDraft }) {
  const router = useRouter();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [saved, setSaved] = useState<
    | Pick<
        ArticleDraft,
        "id" | "slug" | "updated_at" | "cover_url" | "is_published"
      >
    | undefined
  >(initial);
  const [file, setFile] = useState<{ source: File; preview: string } | null>(
    null,
  );
  const [removeCover, setRemoveCover] = useState(false);
  const [coverError, setCoverError] = useState("");
  const [imageError, setImageError] = useState("");
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [publicationMessage, setPublicationMessage] = useState<{
    text: string;
    error?: boolean;
  }>();
  const [pending, setPending] = useState<
    "save" | "publication" | "image" | null
  >(null);
  const submitting = useRef(false);
  const coverInput = useRef<HTMLInputElement>(null);
  const editor = useEditor({
    extensions,
    content: initial?.content_html ?? "",
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": "article-content-label",
        class: "article-prose",
      },
    },
  });

  const preview = file?.preview;
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const cover = preview ?? (removeCover ? null : saved?.cover_url);
  const generatedSlug = articleSlug(title);

  async function uploadImage(source: File) {
    if (!editor || submitting.current) return;
    setImageError("");
    if (
      !articleCoverTypes.includes(source.type) ||
      !source.size ||
      source.size > articleCoverMaxBytes
    ) {
      setImageError("Chọn ảnh JPEG, PNG hoặc WebP có dung lượng tối đa 4 MB.");
      return;
    }

    const position = editor.state.selection.to;
    const body = new FormData();
    body.set("file", source);
    submitting.current = true;
    setPending("image");
    editor.setEditable(false);
    try {
      const response = await fetch("/api/admin/articles/images", {
        method: "POST",
        body,
      });
      if (response.status === 413)
        throw new Error("Ảnh nội dung vượt giới hạn 4 MB.");
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Không thể tải ảnh lên.");
      if (editor.isDestroyed) return;
      editor.setEditable(true);
      const inserted = editor
        .chain()
        .focus()
        .insertContentAt(position, {
          type: ArticleImage.name,
          attrs: { src: result.url },
        })
        .run();
      if (!inserted) throw new Error("Không thể chèn ảnh tại vị trí đã chọn.");
    } catch (error) {
      setImageError(
        error instanceof Error &&
          !(error instanceof SyntaxError) &&
          !(error instanceof TypeError)
          ? error.message
          : "Không thể tải ảnh lên. Vui lòng thử lại.",
      );
    } finally {
      submitting.current = false;
      setPending(null);
      if (!editor.isDestroyed && !editor.isEditable) editor.setEditable(true);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || submitting.current || coverError) return;
    const html = editor.getHTML();
    if (!editor.getText().trim() && !html.includes("<img ")) {
      setMessage({ text: "Hãy nhập nội dung bài viết.", error: true });
      editor.commands.focus();
      return;
    }
    const body = new FormData(event.currentTarget);
    if (new TextEncoder().encode(html).byteLength > articleContentMaxBytes) {
      setMessage({
        text: "Nội dung bài viết vượt giới hạn dung lượng.",
        error: true,
      });
      return;
    }

    const effectiveSlug = slug.trim() || generatedSlug;
    if (!effectiveSlug) {
      setMessage({ text: "Hãy nhập slug cho bài viết.", error: true });
      event.currentTarget
        .querySelector<HTMLInputElement>("#article-slug")
        ?.focus();
      return;
    }
    body.set("slug", effectiveSlug);
    body.set("content_html", html);
    if (saved) {
      body.set("id", saved.id);
      body.set("updated_at", saved.updated_at);
    }
    if (file) body.set("cover", file.source);
    if (removeCover) body.set("remove_cover", "true");
    submitting.current = true;
    setPending("save");
    setMessage(undefined);
    setPublicationMessage(undefined);
    editor.setEditable(false);
    try {
      const response = await fetch("/api/admin/articles", {
        method: saved ? "PATCH" : "POST",
        body,
      });
      if (response.status === 413)
        throw new Error("Nội dung hoặc ảnh bìa vượt giới hạn dung lượng.");
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Không thể lưu bài viết.");
      setSaved(result.article);
      setSlug(result.article.slug);
      setRemoveCover(false);
      setFile(null);
      if (coverInput.current) coverInput.current.value = "";
      setMessage({ text: "Đã lưu bài viết." });
      if (!saved) router.replace(`/admin/articles/${result.article.id}/edit`);
    } catch (error) {
      setMessage({
        text:
          error instanceof Error &&
          !(error instanceof SyntaxError) &&
          !(error instanceof TypeError)
            ? error.message
            : "Không thể xác nhận đã lưu bài viết. Vui lòng kiểm tra lại kết nối.",
        error: true,
      });
    } finally {
      submitting.current = false;
      setPending(null);
      editor.setEditable(true);
    }
  }

  async function changePublication() {
    if (!saved || submitting.current) return;
    const publish = !saved.is_published;
    submitting.current = true;
    setPending("publication");
    setPublicationMessage(undefined);
    setMessage(undefined);
    editor?.setEditable(false);
    try {
      const response = await fetch("/api/admin/articles/publication", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: saved.id,
          updated_at: saved.updated_at,
          is_published: publish,
        }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Không thể đổi trạng thái bài viết.");
      setSaved(result.article);
      setPublicationMessage({
        text: publish
          ? "Bài viết đã được xuất bản."
          : "Bài viết đã được chuyển về bản nháp.",
      });
    } catch (error) {
      setPublicationMessage({
        text:
          error instanceof Error &&
          !(error instanceof SyntaxError) &&
          !(error instanceof TypeError)
            ? error.message
            : "Không thể xác nhận trạng thái bài viết. Vui lòng kiểm tra lại kết nối.",
        error: true,
      });
    } finally {
      submitting.current = false;
      setPending(null);
      editor?.setEditable(true);
    }
  }

  return (
    <form className="article-form" onSubmit={save}>
      <Link href="/admin/articles" className="article-back">
        <ArrowLeft size={16} /> Bài viết
      </Link>
      <header className="admin-page-heading">
        <div>
          <h1>{initial ? "Chỉnh sửa bài viết" : "Tạo bài viết"}</h1>
          <p>{saved?.is_published ? "Đã xuất bản" : "Bản nháp"}</p>
        </div>
        <button
          className="admin-button"
          type="submit"
          disabled={!editor || pending !== null || !!coverError}
        >
          <Save size={16} />{" "}
          {pending === "save"
            ? "Đang lưu…"
            : saved?.is_published
              ? "Lưu thay đổi"
              : "Lưu bản nháp"}
        </button>
      </header>
      {message ? (
        <p
          className={
            message.error
              ? "article-feedback article-error"
              : "article-feedback"
          }
          role={message.error ? "alert" : "status"}
        >
          {message.text}
        </p>
      ) : null}
      <fieldset className="article-form-grid" disabled={pending !== null}>
        <div className="article-main">
          <section
            className="admin-editor-section article-details"
            aria-label="Thông tin bài viết"
          >
            <div className="admin-field">
              <label htmlFor="article-title">
                Tiêu đề <em>*</em>
              </label>
              <input
                id="article-title"
                name="title"
                required
                maxLength={200}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Nhập tiêu đề bài viết"
              />
            </div>
            <div className="admin-field">
              <label htmlFor="article-excerpt">Tóm tắt</label>
              <textarea
                id="article-excerpt"
                name="excerpt"
                rows={2}
                maxLength={500}
                defaultValue={initial?.excerpt ?? ""}
                placeholder="Mô tả ngắn về bài viết"
              />
            </div>
          </section>
          <section
            className="admin-editor-section article-writing"
            aria-labelledby="article-content-label"
          >
            <h2 id="article-content-label">Nội dung bài viết</h2>
            <div className="article-writing-surface">
              {editor ? (
                <ArticleToolbar editor={editor} onUploadImage={uploadImage} />
              ) : null}
              {pending === "image" ? (
                <p className="article-image-feedback" role="status">
                  Đang tải ảnh và chuyển sang WebP…
                </p>
              ) : null}
              {imageError ? (
                <p
                  className="article-image-feedback article-error"
                  role="alert"
                >
                  {imageError}
                </p>
              ) : null}
              <EditorContent editor={editor} />
            </div>
          </section>
        </div>
        <aside className="article-sidebar">
          <section
            className="admin-editor-section article-details"
            aria-labelledby="article-publication"
          >
            <h2 id="article-publication">Xuất bản</h2>
            {saved ? (
              <>
                {!saved.is_published ? (
                  <p className="article-publication-help">
                    Xuất bản phiên bản đã lưu của bài viết.
                  </p>
                ) : null}
                <button
                  type="button"
                  className={
                    saved.is_published
                      ? "admin-button admin-button--quiet"
                      : "admin-button"
                  }
                  onClick={() => void changePublication()}
                >
                  {pending === "publication"
                    ? "Đang cập nhật…"
                    : saved.is_published
                      ? "Gỡ xuất bản"
                      : "Xuất bản"}
                </button>
                {saved.is_published ? (
                  <a
                    className="article-publication-link"
                    href={blogArticlePath(saved.slug)}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Xem bài công khai{" "}
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </a>
                ) : null}
                {publicationMessage ? (
                  <p
                    className={
                      publicationMessage.error
                        ? "article-error"
                        : "article-publication-help"
                    }
                    role={publicationMessage.error ? "alert" : "status"}
                  >
                    {publicationMessage.text}
                  </p>
                ) : null}
              </>
            ) : (
              <p className="article-publication-help">
                Lưu bản nháp trước khi xuất bản.
              </p>
            )}
          </section>
          <section
            className="admin-editor-section article-details"
            aria-labelledby="article-settings"
          >
            <h2 id="article-settings">Thông tin phân loại</h2>
            <div className="admin-field">
              <label htmlFor="article-type">Loại bài viết</label>
              <select
                id="article-type"
                name="type"
                defaultValue={initial?.type ?? "news"}
              >
                {Object.entries(articleTypes).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="admin-field">
              <label htmlFor="article-slug">Slug</label>
              <input
                id="article-slug"
                name="slug"
                maxLength={120}
                value={slug}
                pattern={
                  slug === initial?.slug ? undefined : articleSlugPattern
                }
                placeholder={generatedSlug || "tieu-de-bai-viet"}
                onChange={(event) => setSlug(event.target.value)}
                aria-describedby="article-slug-help"
              />
              <small id="article-slug-help">Để trống để tạo từ tiêu đề.</small>
            </div>
          </section>
          <section
            className="admin-editor-section article-details"
            aria-labelledby="article-cover-label"
          >
            <h2 id="article-cover-label">Ảnh bìa</h2>
            {cover ? (
              // eslint-disable-next-line @next/next/no-img-element -- The selected file uses a temporary blob URL.
              <img
                className="article-cover"
                src={cover}
                alt="Xem trước ảnh bìa"
              />
            ) : (
              <div className="article-cover article-cover--empty">
                <ImagePlus size={24} aria-hidden="true" />
                <span>Chưa có ảnh bìa</span>
              </div>
            )}
            <div className="admin-field">
              <label htmlFor="article-cover">Chọn ảnh bìa</label>
              <input
                id="article-cover"
                ref={coverInput}
                type="file"
                accept={articleCoverTypes.join(",")}
                aria-describedby="article-cover-help"
                aria-invalid={!!coverError}
                onChange={(event) => {
                  const source = event.target.files?.[0];
                  if (!source) return;
                  if (
                    !articleCoverTypes.includes(source.type) ||
                    !source.size ||
                    source.size > articleCoverMaxBytes
                  ) {
                    setCoverError(
                      "Chọn ảnh JPEG, PNG hoặc WebP có dung lượng tối đa 4 MB.",
                    );
                    event.target.value = "";
                    return;
                  }
                  setCoverError("");
                  setFile({ source, preview: URL.createObjectURL(source) });
                  setRemoveCover(false);
                }}
              />
              <small id="article-cover-help">
                JPEG, PNG hoặc WebP · tối đa 4 MB.
              </small>
            </div>
            {coverError ? (
              <p className="article-error" role="alert">
                {coverError}
              </p>
            ) : null}
            {cover || coverError || removeCover ? (
              <button
                type="button"
                className="admin-button admin-button--quiet"
                onClick={() => {
                  setRemoveCover(
                    !coverError && !file && !removeCover && !!saved?.cover_url,
                  );
                  setCoverError("");
                  setFile(null);
                  if (coverInput.current) coverInput.current.value = "";
                }}
              >
                {coverError
                  ? "Bỏ qua tệp lỗi"
                  : removeCover
                    ? "Giữ ảnh bìa hiện tại"
                    : file
                      ? "Bỏ ảnh vừa chọn"
                      : "Gỡ ảnh bìa"}
              </button>
            ) : null}
          </section>
        </aside>
      </fieldset>
    </form>
  );
}
