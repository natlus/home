import { navigate } from "astro:transitions/client";
import { useHotkeys } from "react-hotkeys-hook";

export default function NavLink({
  href,
  label,
  children,
  shortcut,
  target,
  current,
}: {
  href: string;
  label: string;
  children?: React.ReactNode;
  shortcut: string;
  target?: "_blank";
  current?: boolean;
}) {
  useHotkeys(shortcut, () => {
    if (target === "_blank") {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }

    navigate(href);
  });

  return (
    <a
      href={href}
      className="nav-link flex flex-row items-end gap-[6px]"
      target={target}
      rel={target === "_blank" ? "noopener noreferrer" : undefined}
      aria-current={current ? "page" : undefined}
    >
      <span className="tag max-sm:hidden!">{shortcut}</span>
      <span className="reflection" data-text={label}>
        {label}
      </span>
      {children}
    </a>
  );
}
