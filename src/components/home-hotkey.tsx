import { navigate } from "astro:transitions/client";
import { useHotkeys } from "react-hotkeys-hook";

export default function HomeHotkey() {
  useHotkeys("h", () => {
    navigate("/");
  });

  return null;
}
