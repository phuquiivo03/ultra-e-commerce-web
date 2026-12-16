import { Node } from "@tiptap/core";
import {
  articleImageAlignments,
  articleImageWidths,
} from "@/lib/articles/model";

export const ArticleImage = Node.create({
  name: "articleImage",
  group: "block",
  draggable: true,
  addAttributes() {
    return {
      src: { default: null, isRequired: true },
      alt: { default: "" },
      width: {
        default: "100%",
        parseHTML: (image) =>
          articleImageWidths.find((width) => width === image.style.width),
        renderHTML: ({ width }) => ({ style: `width:${width}` }),
      },
      align: {
        default: "center",
        parseHTML: (image) =>
          articleImageAlignments.find((align) => align === image.dataset.align),
        renderHTML: ({ align }) => ({ "data-align": align }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "img[src][data-align]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["img", HTMLAttributes];
  },
});
