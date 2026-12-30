"use client";

export function ProductSectionNavigation({
  sections,
  active,
  onSelect,
}: {
  sections: { id: string; label: string }[];
  active: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="pdp-section-nav" role="tablist" aria-label="Nội dung sản phẩm">
      {sections.map((section, index) => (
        <button
          key={section.id}
          id={`product-tab-${section.id}`}
          type="button"
          role="tab"
          aria-controls={`product-panel-${section.id}`}
          aria-selected={active === section.id}
          tabIndex={active === section.id ? 0 : -1}
          onClick={() => onSelect(section.id)}
          onKeyDown={(event) => {
            let nextIndex = index;
            switch (event.key) {
              case "ArrowLeft":
                nextIndex = (index + sections.length - 1) % sections.length;
                break;
              case "ArrowRight":
                nextIndex = (index + 1) % sections.length;
                break;
              case "Home":
                nextIndex = 0;
                break;
              case "End":
                nextIndex = sections.length - 1;
                break;
              default:
                return;
            }
            event.preventDefault();
            const next = sections[nextIndex].id;
            onSelect(next);
            document.getElementById(`product-tab-${next}`)?.focus();
          }}
        >
          {section.label}
        </button>
      ))}
    </div>
  );
}
