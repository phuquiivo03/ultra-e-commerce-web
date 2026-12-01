import Link from "next/link";
import { Icon } from "@/components/ui/icon";

export function CollectionBanner({
  id,
  eyebrow,
  title,
  highlight,
  description,
  level = 1,
  action,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  highlight?: string;
  description: string;
  level?: 1 | 2;
  action?: { label: string; href: string };
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <section
      className={`collection-banner collection-banner--${level === 1 ? "category" : "support"}`}
      aria-labelledby={id}
    >
      <div>
        {eyebrow ? <p className="eyebrow eyebrow--light">{eyebrow}</p> : null}
        <Heading id={id}>
          {title}
          {highlight ? (
            <>
              {" "}
              <em>{highlight}</em>
            </>
          ) : null}
        </Heading>
        <p className="collection-banner__description">{description}</p>
      </div>
      {action ? (
        <Link className="button button--light" href={action.href}>
          {action.label}
          <Icon name="arrow-right" size={17} />
        </Link>
      ) : null}
    </section>
  );
}
