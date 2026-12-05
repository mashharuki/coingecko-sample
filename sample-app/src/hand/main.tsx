import { createRoot } from "react-dom/client";
import Game from "./Game";
createRoot(document.getElementById("root")!).render(<Game />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/hand/sw.js").catch(console.error);
