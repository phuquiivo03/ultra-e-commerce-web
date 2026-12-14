"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  File,
  FileArchive,
  FileAudio,
  FileCode,
  FileImage,
  FileSpreadsheet,
  FileText,
  FileVideo,
  Folder,
  FolderOpen,
  Presentation,
} from "lucide-react";
import styles from "./knowledge.module.css";

type Entry = { id: string; title: string; url: string };
type DocumentEntry = Entry & { type: "file"; mimeType?: string };
export type KnowledgeEntry =
  DocumentEntry | (Entry & { type: "folder"; children?: KnowledgeEntry[] });

const fileIcons = {
  pdf: FileText,
  document: FileText,
  spreadsheet: FileSpreadsheet,
  presentation: Presentation,
  image: FileImage,
  audio: FileAudio,
  video: FileVideo,
  archive: FileArchive,
  code: FileCode,
  other: File,
};

function fileKind(extension: string, mime: string) {
  if (extension === "pdf" || mime === "application/pdf") return "pdf";
  if (
    /^(docx?|docm|dotx|odt)$/.test(extension) ||
    /wordprocessing|msword/.test(mime)
  )
    return "document";
  if (/^(xlsx?|ods|csv)$/.test(extension) || /spreadsheet|ms-excel/.test(mime))
    return "spreadsheet";
  if (
    /^(pptx?|ppsx?|odp|kpr)$/.test(extension) ||
    /presentation|ms-powerpoint/.test(mime)
  )
    return "presentation";
  if (
    /^(jpe?g|png|gif|webp|avif|svg|bmp)$/.test(extension) ||
    mime.startsWith("image/")
  )
    return "image";
  if (/^(mp3|m4a|wav|ogg|flac)$/.test(extension) || mime.startsWith("audio/"))
    return "audio";
  if (/^(mp4|mkv|webm|mov|avi)$/.test(extension) || mime.startsWith("video/"))
    return "video";
  if (/^(zip|rar|7z|gz|tar)$/.test(extension) || /zip|compressed/.test(mime))
    return "archive";
  if (/^(c|cpp|h|py|m|js|ts|v|vhd|html|xml|tex)$/.test(extension))
    return "code";
  return "other";
}

function DocumentRow({ entry }: { entry: DocumentEntry }) {
  const extension = entry.title.match(/\.([^./]+)$/)?.[1]?.toLowerCase() ?? "";
  const kind = fileKind(extension, entry.mimeType ?? "");
  const FileIcon = fileIcons[kind];

  return (
    <a
      className={`${styles.row} ${styles.file}`}
      href={entry.url}
      target="_blank"
      rel="noopener noreferrer"
    >
      <span className={styles.entryIcon} data-kind={kind} aria-hidden="true">
        <FileIcon size={17} />
      </span>
      <span className={styles.entryName}>{entry.title}</span>
      {extension ? (
        <span className={styles.extension} aria-hidden="true">
          {extension}
        </span>
      ) : null}
      <ArrowUpRight className={styles.external} size={16} aria-hidden="true" />
      <span className="visually-hidden"> (mở trong thẻ mới)</span>
    </a>
  );
}

type TreeProps = {
  entries: KnowledgeEntry[];
  expanded: Set<string>;
  loadState: "idle" | "loading" | "error";
  onToggle: (entry: Extract<KnowledgeEntry, { type: "folder" }>) => void;
  onLoad: () => void;
};

function TreeLevel({
  entries,
  expanded,
  loadState,
  onToggle,
  onLoad,
}: TreeProps) {
  return (
    <ul className={styles.tree}>
      {entries.map((entry) => {
        if (entry.type === "file") {
          return (
            <li key={entry.id}>
              <DocumentRow entry={entry} />
            </li>
          );
        }

        const open = expanded.has(entry.id);
        const FolderIcon = open ? FolderOpen : Folder;

        return (
          <li key={entry.id}>
            <button
              className={`${styles.row} ${styles.folder}`}
              aria-expanded={open}
              onClick={() => onToggle(entry)}
              type="button"
            >
              <ChevronRight
                className={styles.chevron}
                size={15}
                aria-hidden="true"
              />
              <span
                className={styles.entryIcon}
                data-kind="folder"
                aria-hidden="true"
              >
                <FolderIcon size={18} />
              </span>
              <span className={styles.entryName}>{entry.title}</span>
            </button>
            {open ? (
              entry.children?.length ? (
                <TreeLevel
                  entries={entry.children}
                  expanded={expanded}
                  loadState={loadState}
                  onToggle={onToggle}
                  onLoad={onLoad}
                />
              ) : (
                <div className={styles.folderMessage}>
                  {entry.children ? (
                    <span>Thư mục trống.</span>
                  ) : loadState === "error" ? (
                    <>
                      <span role="status">Không tải được thư mục.</span>
                      <button type="button" onClick={onLoad}>
                        Thử lại
                      </button>
                    </>
                  ) : (
                    <span role="status">Đang tải thư mục…</span>
                  )}
                </div>
              )
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function KnowledgeTree({
  initialRoots,
}: {
  initialRoots: KnowledgeEntry[];
}) {
  const [roots, setRoots] = useState(initialRoots);
  const [loadState, setLoadState] = useState<TreeProps["loadState"]>("idle");
  const [expanded, setExpanded] = useState(
    () =>
      new Set(
        initialRoots
          .filter((entry) => entry.type === "folder")
          .map((entry) => entry.id),
      ),
  );

  async function loadTree() {
    if (loadState === "loading") return;
    setLoadState("loading");
    try {
      const response = await fetch("/data/knowledges/tdtu-knowledge-docs.json");
      if (!response.ok) throw new Error("Knowledge data unavailable");
      const data: { roots: KnowledgeEntry[] } = await response.json();
      setRoots(data.roots);
      setLoadState("idle");
    } catch {
      setLoadState("error");
    }
  }

  function toggleFolder(entry: Extract<KnowledgeEntry, { type: "folder" }>) {
    if (!expanded.has(entry.id) && !entry.children) void loadTree();
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(entry.id)) next.delete(entry.id);
      else next.add(entry.id);
      return next;
    });
  }

  return (
    <div className={styles.treeBody}>
      <TreeLevel
        entries={roots}
        expanded={expanded}
        loadState={loadState}
        onToggle={toggleFolder}
        onLoad={loadTree}
      />
    </div>
  );
}
