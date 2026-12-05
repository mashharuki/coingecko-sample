import { useState } from "react";
import { Box, Flex, Heading } from "lism-css/react";
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Code2,
  Layers3,
  WalletCards,
} from "lucide-react";
import { apiEndpoints, type ApiCallResult } from "./api";
import { useTranslation } from "./i18n";
import { ApiExplorer } from "./components/ApiExplorer";
import { MarketAgent } from "./components/MarketAgent";
import {
  RwaAnalytics,
  TradingScreener,
  WalletAnalysis,
} from "./components/Workflows";
import "./App.css";

type SectionId = "explorer" | "wallet" | "rwa" | "screener" | "agent";

const sections = [
  { id: "explorer", labelKey: "app.apiExplorer", icon: Code2 },
  { id: "wallet", labelKey: "app.wallet", icon: WalletCards },
  { id: "rwa", labelKey: "app.rwaAnalytics", icon: CircleDollarSign },
  { id: "screener", labelKey: "app.tradingScreener", icon: BarChart3 },
  { id: "agent", labelKey: "app.marketAgent", icon: Layers3 },
] as const;

function App() {
  const { t } = useTranslation();
  const [activeSection, setActiveSection] = useState<SectionId>("explorer");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [, setLastResult] = useState<ApiCallResult | null>(null);
  const section = sections.find(({ id }) => id === activeSection)!;
  const descriptions: Record<SectionId, string> = {
    explorer: t("app.apiExplorerDescription", { count: apiEndpoints.length }),
    wallet: t("app.walletDescription"),
    rwa: t("app.rwaDescription"),
    screener: t("app.screenerDescription"),
    agent: t("app.agentDescription"),
  };

  return (
    <Flex className={`app-shell${sidebarCollapsed ? " is-collapsed" : ""}`}>
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            cg
          </span>
          {!sidebarCollapsed && <span>CoinGecko Lab</span>}
        </div>
        <nav className="primary-nav" aria-label={t("app.navigation")}>
          <a className="nav-item" href="/hand/" aria-label="Market Hand で遊ぶ"><span aria-hidden="true">♠</span>{!sidebarCollapsed && "Market Hand"}</a>
          {sections.map(({ id, labelKey, icon: Icon }) => {
            const label = t(labelKey);
            return (
              <button
                className={`nav-item${activeSection === id ? " is-active" : ""}`}
                key={id}
                onClick={() => setActiveSection(id)}
                type="button"
                aria-label={label}
                title={sidebarCollapsed ? label : undefined}
                aria-current={activeSection === id ? "page" : undefined}
              >
                <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
                {!sidebarCollapsed && <span>{label}</span>}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-footer">
          {!sidebarCollapsed && <p>{t("app.savedResponses")}</p>}
          <button
            className="collapse-button"
            type="button"
            onClick={() => setSidebarCollapsed((current) => !current)}
            aria-label={
              sidebarCollapsed
                ? t("app.expandSidebar")
                : t("app.collapseSidebar")
            }
          >
            {sidebarCollapsed ? (
              <ChevronRight size={17} aria-hidden="true" />
            ) : (
              <ChevronLeft size={17} aria-hidden="true" />
            )}
            {!sidebarCollapsed && <span>{t("app.collapseMenu")}</span>}
          </button>
        </div>
      </aside>

      <Box className="main-column">
        <header className="page-header">
          <div>
            <p className="eyebrow">CoinGecko Pro</p>
            <Heading level="1">{t(section.labelKey)}</Heading>
            <p className="page-description">{descriptions[activeSection]}</p>
          </div>
          <span className="api-count">
            {t("app.apiCount", { count: apiEndpoints.length })}
          </span>
        </header>
        <main className="page-content">
          {activeSection === "explorer" && (
            <ApiExplorer onResult={setLastResult} />
          )}
          {activeSection === "wallet" && (
            <WalletAnalysis onResult={setLastResult} />
          )}
          {activeSection === "rwa" && <RwaAnalytics onResult={setLastResult} />}
          {activeSection === "screener" && (
            <TradingScreener onResult={setLastResult} />
          )}
          {activeSection === "agent" && <MarketAgent />}
        </main>
      </Box>
    </Flex>
  );
}

export default App;
