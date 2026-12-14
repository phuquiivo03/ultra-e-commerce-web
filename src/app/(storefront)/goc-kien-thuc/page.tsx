import type { Metadata } from "next";
import { LibraryBig } from "lucide-react";
import { Breadcrumb } from "@/components/breadcrumb";
import knowledge from "../../../../public/data/knowledges/tdtu-knowledge-docs.json";
import { KnowledgeTree, type KnowledgeEntry } from "./knowledge-tree";
import styles from "./knowledge.module.css";

export const metadata: Metadata = {
  title: "Góc kiến thức | VOLT Store",
  description: "Thư viện tài liệu Điện–Điện tử TDTU theo cây thư mục.",
};

const roots = knowledge.roots as KnowledgeEntry[];

function countFiles(entries: KnowledgeEntry[]): number {
  return entries.reduce(
    (total, entry) =>
      total + (entry.type === "file" ? 1 : countFiles(entry.children ?? [])),
    0,
  );
}

const initialRoots = roots.map((root) =>
  root.type === "file"
    ? root
    : {
        ...root,
        children: root.children?.map((entry) =>
          entry.type === "folder" && entry.children?.length
            ? { ...entry, children: undefined }
            : entry,
        ),
      },
);

const fileCount = new Intl.NumberFormat("vi-VN").format(countFiles(roots));

export default function KnowledgePage() {
  return (
    <main className={styles.page} id="main-content">
      <div className={`container ${styles.content}`}>
        <Breadcrumb
          items={[
            { label: "Trang chủ", href: "/" },
            { label: "Góc kiến thức" },
          ]}
        />

        <header className={styles.intro}>
          <div className={styles.introIcon} aria-hidden="true">
            <LibraryBig size={28} />
          </div>
          <div>
            <h1>Góc kiến thức</h1>
            <p>{knowledge.title}</p>
          </div>
        </header>

        <section
          className={styles.explorer}
          aria-labelledby="knowledge-heading"
        >
          <header className={styles.explorerHeader}>
            <div>
              <h2 id="knowledge-heading">Thư mục tài liệu</h2>
              <p>Chọn thư mục để mở. Tài liệu mở trong thẻ mới.</p>
            </div>
            <span className={styles.count}>{fileCount} tài liệu</span>
          </header>
          <KnowledgeTree initialRoots={initialRoots} />
        </section>
      </div>
    </main>
  );
}
