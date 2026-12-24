"use client";

import { useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import type { Content } from "@tiptap/core";
import type { Step } from "@tiptap/pm/transform";
import StarterKit from "@tiptap/starter-kit";
import { BackgroundColor, Color, TextStyle } from "@tiptap/extension-text-style";
import { articleCoverMaxBytes, articleCoverTypes } from "@/lib/admin/articles";
import { isArticleLink } from "@/lib/articles/model";
import { ArticleImage } from "./article-image";
import { ArticleToolbar } from "./article-toolbar";

import "@/app/admin/articles/articles.css";

const extensions = [
  StarterKit.configure({
    link: { openOnClick: false, autolink: false, isAllowedUri: isArticleLink },
  }),
  TextStyle,
  Color,
  BackgroundColor,
  ArticleImage,
];

export function useRichTextEditor({
  content,
  labelId,
  imageEndpoint = "/api/admin/articles/images",
  onUpdate,
}: {
  content: Content;
  labelId: string;
  imageEndpoint?: string;
  onUpdate?: () => void;
}) {
  const uploading = useRef(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState("");
  const editor = useEditor({
    extensions,
    content,
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    onUpdate,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-labelledby": labelId,
        class: "article-prose",
      },
    },
  });

  async function uploadImage(source: File) {
    if (!editor?.isEditable || uploading.current) return;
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
    uploading.current = true;
    setUploadingImage(true);
    editor.setEditable(false, false);
    const previewUrl = URL.createObjectURL(source);
    let rollback: Step[] = [];
    try {
      const inserted = editor
        .chain()
        .insertContentAt(position, {
          type: ArticleImage.name,
          attrs: { src: previewUrl },
        })
        .command(({ tr }) => {
          rollback = tr.steps
            .map((step, index) => step.invert(tr.docs[index]))
            .reverse();
          tr.setMeta("addToHistory", false).setMeta("preventUpdate", true).scrollIntoView();
          return true;
        })
        .run();
      if (!inserted) throw new Error("Không thể chèn ảnh tại vị trí đã chọn.");

      const response = await fetch(imageEndpoint, {
        method: "POST",
        body,
      });
      if (response.status === 413)
        throw new Error("Ảnh nội dung vượt giới hạn 4 MB.");
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error ?? "Không thể tải ảnh lên.");
      if (editor.isDestroyed) return;
      const transaction = editor.state.tr.setMeta("addToHistory", false).setMeta("preventUpdate", true);
      for (const step of rollback) transaction.step(step);
      editor.view.dispatch(transaction);
      rollback = [];

      editor.setEditable(true, false);
      const uploaded = editor
        .chain()
        .focus()
        .insertContentAt(position, {
          type: ArticleImage.name,
          attrs: { src: result.url },
        })
        .run();
      if (!uploaded) throw new Error("Không thể chèn ảnh tại vị trí đã chọn.");
    } catch (error) {
      if (rollback.length && !editor.isDestroyed) {
        const transaction = editor.state.tr.setMeta("addToHistory", false).setMeta("preventUpdate", true);
        for (const step of rollback) transaction.step(step);
        editor.view.dispatch(transaction);
      }
      setImageError(
        error instanceof Error &&
          !(error instanceof SyntaxError) &&
          !(error instanceof TypeError)
          ? error.message
          : "Không thể tải ảnh lên. Vui lòng thử lại.",
      );
    } finally {
      URL.revokeObjectURL(previewUrl);
      uploading.current = false;
      setUploadingImage(false);
      if (!editor.isDestroyed && !editor.isEditable) editor.setEditable(true, false);
    }
  }

  return { editor, uploadingImage, imageError, uploadImage };
}

export function RichTextEditor({
  editor,
  uploadingImage,
  imageError,
  uploadImage,
}: ReturnType<typeof useRichTextEditor>) {
  return (
    <div className="article-writing-surface">
      <div className="article-writing-controls">
        {editor ? (
          <ArticleToolbar editor={editor} onUploadImage={uploadImage} />
        ) : null}
        {uploadingImage ? (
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
      </div>
      <EditorContent editor={editor} />
    </div>
  );
}
