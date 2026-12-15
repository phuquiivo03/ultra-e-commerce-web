"use client";

import { useState, type MouseEvent, type ReactNode } from "react";
import { type Editor, useEditorState } from "@tiptap/react";
import {
  Bold,
  Italic,
  Link2,
  List,
  ListOrdered,
  Strikethrough,
  Undo2,
  Redo2,
} from "lucide-react";
import { isArticleLink } from "@/lib/articles/model";

function Tool({
  label,
  active,
  disabled,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="article-tool"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(event: MouseEvent) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const headings = [1, 2, 3, 4, 5, 6] as const;

function pickerColor(value: string | undefined, fallback: string) {
  if (!value) return fallback;
  if (/^#[0-9a-f]{6,8}$/i.test(value)) return value.slice(0, 7);
  if (/^#[0-9a-f]{3,4}$/i.test(value)) {
    return (
      "#" + Array.from(value.slice(1, 4), (digit) => digit + digit).join("")
    );
  }
  const rgb = value.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (!rgb) return fallback;
  return (
    "#" +
    rgb
      .slice(1)
      .map((channel) =>
        Math.min(255, Number(channel)).toString(16).padStart(2, "0"),
      )
      .join("")
  );
}

export function ArticleToolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => ({
      heading:
        headings.find((level) => editor.isActive("heading", { level })) ?? 0,
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      strike: editor.isActive("strike"),
      bullets: editor.isActive("bulletList"),
      numbers: editor.isActive("orderedList"),
      link: editor.isActive("link"),
      color: editor.getAttributes("textStyle").color as string | undefined,
      background: editor.getAttributes("textStyle").backgroundColor as
        string | undefined,
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    }),
  });

  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [invalidLink, setInvalidLink] = useState(false);

  function applyLink() {
    const url = linkUrl?.trim() ?? "";
    if (!isArticleLink(url)) {
      setInvalidLink(true);
      return;
    }
    if (editor.state.selection.empty && !editor.isActive("link")) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: url,
          marks: [{ type: "link", attrs: { href: url } }],
        })
        .run();
    } else {
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setLink({ href: url })
        .run();
    }
    setLinkUrl(null);
  }

  return (
    <>
      <div
        className="article-toolbar"
        role="group"
        aria-label="Định dạng nội dung"
      >
        <select
          aria-label="Kiểu đoạn văn"
          value={state.heading}
          onChange={(event) => {
            const level = headings.find(
              (value) => value === Number(event.target.value),
            );
            if (level) editor.chain().focus().setHeading({ level }).run();
            else editor.chain().focus().setParagraph().run();
          }}
        >
          <option value="0">Đoạn văn</option>
          {headings.slice(0, 4).map((level) => (
            <option key={level} value={level}>
              Tiêu đề {level}
            </option>
          ))}
          {state.heading === 5 || state.heading === 6 ? (
            <option value={state.heading}>Tiêu đề {state.heading}</option>
          ) : null}
        </select>
        <div className="article-tool-group">
          <Tool
            label="In đậm"
            active={state.bold}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Bold size={16} />
          </Tool>
          <Tool
            label="In nghiêng"
            active={state.italic}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Italic size={16} />
          </Tool>
          <Tool
            label="Gạch ngang"
            active={state.strike}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <Strikethrough size={16} />
          </Tool>
        </div>
        <div className="article-tool-group">
          <label className="article-color" title="Màu chữ">
            <span aria-hidden="true">A</span>
            <input
              type="color"
              aria-label="Màu chữ"
              value={pickerColor(state.color, "#111827")}
              onChange={(event) => editor.commands.setColor(event.target.value)}
            />
          </label>
          <label
            className="article-color article-color--highlight"
            title="Màu nền chữ"
          >
            <span aria-hidden="true">A</span>
            <input
              type="color"
              aria-label="Màu nền chữ"
              value={pickerColor(state.background, "#fde68a")}
              onChange={(event) =>
                editor.commands.setBackgroundColor(event.target.value)
              }
            />
          </label>
          <Tool
            label="Xóa màu chữ và màu nền"
            disabled={!state.color && !state.background}
            onClick={() =>
              editor.chain().focus().unsetColor().unsetBackgroundColor().run()
            }
          >
            ×
          </Tool>
        </div>
        <div className="article-tool-group">
          <Tool
            label="Danh sách dấu đầu dòng"
            active={state.bullets}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <List size={16} />
          </Tool>
          <Tool
            label="Danh sách đánh số"
            active={state.numbers}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <ListOrdered size={16} />
          </Tool>
          <Tool
            label="Chèn hoặc sửa liên kết"
            active={state.link || linkUrl !== null}
            onClick={() => {
              setInvalidLink(false);
              setLinkUrl(
                linkUrl === null
                  ? (editor.getAttributes("link").href ?? "")
                  : null,
              );
            }}
          >
            <Link2 size={16} />
          </Tool>
        </div>
        <div className="article-tool-group">
          <Tool
            label="Hoàn tác"
            disabled={!state.canUndo}
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Undo2 size={16} />
          </Tool>
          <Tool
            label="Làm lại"
            disabled={!state.canRedo}
            onClick={() => editor.chain().focus().redo().run()}
          >
            <Redo2 size={16} />
          </Tool>
        </div>
      </div>
      {linkUrl !== null ? (
        <div className="article-link-editor">
          <div className="admin-field">
            <label htmlFor="article-link">Địa chỉ liên kết</label>
            <input
              id="article-link"
              type="text"
              inputMode="url"
              placeholder="https://…"
              maxLength={2000}
              autoFocus
              value={linkUrl}
              aria-invalid={invalidLink}
              onChange={(event) => {
                setLinkUrl(event.target.value);
                setInvalidLink(false);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  applyLink();
                }
                if (event.key === "Escape") {
                  setLinkUrl(null);
                  editor.commands.focus();
                }
              }}
            />
          </div>
          <button
            type="button"
            className="admin-button admin-button--quiet"
            onClick={applyLink}
          >
            Áp dụng
          </button>
          {state.link ? (
            <button
              type="button"
              className="admin-button admin-button--quiet"
              onClick={() => {
                editor
                  .chain()
                  .focus()
                  .extendMarkRange("link")
                  .unsetLink()
                  .run();
                setLinkUrl(null);
              }}
            >
              Gỡ liên kết
            </button>
          ) : null}
          <button
            type="button"
            className="admin-button admin-button--quiet"
            onClick={() => {
              setLinkUrl(null);
              editor.commands.focus();
            }}
          >
            Hủy
          </button>
          {invalidLink ? (
            <p className="article-error" role="alert">
              Nhập liên kết HTTP(S), đường dẫn bắt đầu bằng / hoặc liên kết đến
              một mục trong trang.
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
