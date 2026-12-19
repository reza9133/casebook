import { Suspense, lazy } from "react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Loading } from "./components/ui";
import { ChainProvider } from "./state/chain";
import { ModeProvider } from "./state/mode";
import { TxProvider } from "./state/tx";
import { WalletProvider } from "./state/wallet";
import Home from "./pages/Home";
import Charters from "./pages/Charters";
import CharterNew from "./pages/CharterNew";
import CharterDetail from "./pages/CharterDetail";
import Docket from "./pages/Docket";
import CaseDetail from "./pages/CaseDetail";
import FileCase from "./pages/FileCase";
import CaseLaw from "./pages/CaseLaw";
import Account from "./pages/Account";
import Ledger from "./pages/Ledger";
import NotFound from "./pages/NotFound";

const Docs = lazy(() => import("./docs/Docs"));
const Demo = lazy(() => import("./pages/Demo"));

export default function App() {
  return (
    <HashRouter>
    <ModeProvider>
      <WalletProvider>
        <ChainProvider>
          <TxProvider>
              <Suspense fallback={<div className="wrap page"><Loading /></div>}>
                <Routes>
                  <Route element={<Layout />}>
                    <Route index element={<Home />} />
                    <Route path="charters" element={<Charters />} />
                    <Route path="charters/new" element={<CharterNew />} />
                    <Route path="charters/:id" element={<CharterDetail />} />
                    <Route path="docket" element={<Docket />} />
                    <Route path="cases/:id" element={<CaseDetail />} />
                    <Route path="file" element={<FileCase />} />
                    <Route path="file/:charterId" element={<FileCase />} />
                    <Route path="case-law" element={<CaseLaw />} />
                    <Route path="account" element={<Account />} />
                    <Route path="ledger" element={<Ledger />} />
                    <Route path="docs" element={<Docs />} />
                    <Route path="docs/:section" element={<Docs />} />
                    <Route path="demo" element={<Demo />} />
                    <Route path="*" element={<NotFound />} />
                  </Route>
                </Routes>
              </Suspense>
          </TxProvider>
        </ChainProvider>
      </WalletProvider>
    </ModeProvider>
    </HashRouter>
  );
}
