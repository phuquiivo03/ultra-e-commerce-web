"use client";

import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { type Editor, useEditorState } from "@tiptap/react";
import { Fragment } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import {
  ArrowDown,
  ArrowUp,
  Bold,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Strikethrough,
  Undo2,
  Redo2,
  Trash2,
} from "lucide-react";
import { articleCoverTypes } from "@/lib/admin/articles";
import { articleImageWidths, isArticleLink } from "@/lib/articles/model";
import { ArticleImage } from "./article-image";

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

function imageMove(selection: NodeSelection, direction: -1 | 1) {
  const { $from, node } = selection;
  const index = $from.index();
  const sibling = $from.parent.maybeChild(index + direction);
  if (!sibling) return;
  const up = direction === -1;
  const content = Fragment.fromArray(up ? [node, sibling] : [sibling, node]);
  const start = up ? index - 1 : index;
  if (!$from.parent.canReplace(start, start + 2, content)) return;
  const from = up ? selection.from - sibling.nodeSize : selection.from;
  return {
    content,
    from,
    to: from + content.size,
    imagePosition: up ? from : from + sibling.nodeSize,
  };
}

export function ArticleToolbar({
  editor,
  onUploadImage,
}: {
  editor: Editor;
  onUploadImage: (file: File) => void;
}) {
  const state = useEditorState({
    editor,
    selector: ({ editor }) => {
      const { selection } = editor.state;
      const image =
        selection instanceof NodeSelection &&
        selection.node.type.name === ArticleImage.name
          ? {
              width: selection.node.attrs.width as string,
              align: selection.node.attrs.align as string,
              canMoveUp: !!imageMove(selection, -1),
              canMoveDown: !!imageMove(selection, 1),
            }
          : null;
      return {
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
        image,
      };
    },
  });

  const imageInput = useRef<HTMLInputElement>(null);
  const [linkUrl, setLinkUrl] = useState<string | null>(null);
  const [invalidLink, setInvalidLink] = useState(false);

  function moveImage(direction: -1 | 1) {
    const { selection, tr } = editor.state;
    if (
      !(selection instanceof NodeSelection) ||
      selection.node.type.name !== ArticleImage.name
    )
      return;
    const move = imageMove(selection, direction);
    if (!move) return;
    tr.replaceWith(move.from, move.to, move.content);
    tr.setSelection(NodeSelection.create(tr.doc, move.imagePosition));
    editor.view.dispatch(tr.scrollIntoView());
    editor.commands.focus();
  }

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
        <input
          ref={imageInput}
          type="file"
          accept={articleCoverTypes.join(",")}
          aria-label="Ảnh nội dung"
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) onUploadImage(file);
          }}
        />
        <Tool
          label="Chèn ảnh nội dung"
          onClick={() => imageInput.current?.click()}
        >
          <ImagePlus size={16} />
        </Tool>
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
      {state.image ? (
        <div
          className="article-toolbar article-image-tools"
          role="group"
          aria-label="Chỉnh ảnh nội dung"
        >
          <select
            aria-label="Kích thước ảnh"
            value={state.image.width}
            onChange={(event) =>
              editor
                .chain()
                .focus()
                .updateAttributes(ArticleImage.name, {
                  width: event.target.value,
                })
                .run()
            }
          >
            {articleImageWidths.map((width) => (
              <option key={width} value={width}>
                {width}
              </option>
            ))}
          </select>
          <select
            aria-label="Căn lề ảnh"
            value={state.image.align}
            onChange={(event) =>
              editor
                .chain()
                .focus()
                .updateAttributes(ArticleImage.name, {
                  align: event.target.value,
                })
                .run()
            }
          >
            <option value="left">Trái</option>
            <option value="center">Giữa</option>
            <option value="right">Phải</option>
          </select>
          <Tool
            label="Di chuyển ảnh lên"
            disabled={!state.image.canMoveUp}
            onClick={() => moveImage(-1)}
          >
            <ArrowUp size={16} />
          </Tool>
          <Tool
            label="Di chuyển ảnh xuống"
            disabled={!state.image.canMoveDown}
            onClick={() => moveImage(1)}
          >
            <ArrowDown size={16} />
          </Tool>
          <Tool
            label="Xóa ảnh nội dung"
            onClick={() => editor.chain().focus().deleteSelection().run()}
          >
            <Trash2 size={16} />
          </Tool>
        </div>
      ) : null}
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
