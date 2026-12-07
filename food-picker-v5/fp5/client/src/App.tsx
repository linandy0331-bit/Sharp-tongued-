import { AnimatePresence, motion } from "framer-motion";
import { useEffect } from "react";
import { Toaster, toast } from "sonner";
import { api } from "./lib/api";
import { registerSW } from "./lib/push";
import { StoreProvider, useStore } from "./store";
import { LocationGate, TabBar } from "./components/Chrome";
import { FxLayer } from "./components/FxLayer";
import { LockOverlay } from "./components/LockOverlay";
import { PokePopup } from "./components/PokePopup";
import { Spinner } from "./components/ui";
import Auth from "./pages/Auth";
import Decide from "./pages/Decide";
import FriendsPage from "./pages/FriendsPage";
import LogPage from "./pages/LogPage";
import MapPage from "./pages/MapPage";
import MePage from "./pages/MePage";
import { tokenStore } from "./lib/api";

function Shell() {
  const { me, tab } = useStore();

  useEffect(() => { registerSW(); }, []);

  // 邀請連結 ?add=好友碼
  useEffect(() => {
    if (!me) return;
    const code = new URLSearchParams(location.search).get("add");
    if (!code || code === me.friendCode) return;
    history.replaceState(null, "", "/?tab=friends");
    api("/friends/request", { body: { query: code } }).then(() => toast.success("好友邀請已送出")).catch(e => toast.error(e.message));
  }, [me]);

  if (!me && tokenStore.get()) return <div className="flex min-h-[100dvh] items-center justify-center"><Spinner className="h-8 w-8 text-cyan" /></div>;
  if (!me) return <Auth />;

  const Page = { decide: Decide, map: MapPage, log: LogPage, friends: FriendsPage, me: MePage }[tab];
  return (
    <div className="ambient relative mx-auto min-h-[100dvh] max-w-[560px]">
      <AnimatePresence mode="wait">
        <motion.main key={tab} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -18 }} transition={{ duration: 0.18 }}>
          <Page />
        </motion.main>
      </AnimatePresence>
      <TabBar />
      <LocationGate />
      <PokePopup />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <div data-vaul-drawer-wrapper className="min-h-[100dvh] bg-black">
        <Shell />
      </div>
      <LockOverlay />
      <FxLayer />
      <Toaster position="top-center" theme="dark" richColors toastOptions={{ style: { borderRadius: 18, background: "rgba(44,44,46,.92)", backdropFilter: "blur(20px)", border: "none" } }} />
    </StoreProvider>
  );
}
