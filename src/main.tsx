import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import "./index.css";

registerSW({
  immediate: true,
  /** Có Service Worker / precache mới sau deploy — reload để không kẹt bản JS cũ (trình duyệt khác thấy đúng vì chưa cache). */
  onNeedRefresh() {
    window.location.reload();
  },
  onRegisteredSW(_scriptURL, registration) {
    if (registration) void registration.update();
  },
});

createRoot(document.getElementById("root")!).render(<App />);
