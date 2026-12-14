import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
    Home,
    Moon,
    Sun,
    Grid3x3,
    BedDouble,
    Banknote,
    BarChart2,
    RefreshCw,
    Monitor,
    Clock,
    User,
    Power,
    Globe,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "../../context/ThemeContext";
import useAuthStore from "../stores/authStore";
import { getActiveSession } from "../features/cash/services/cashApi";
import { fetchCurrentTerminalConfig } from "../services/terminalConfig";
import usePosStore from "../features/pos/stores/posStore";
import { initCache, refreshCache } from "../services/posCache";
import { getApiBaseUrl } from "../services/apiConfig";
import { useHotelEnabled } from "../features/tables/hooks/useHotelEnabled";

// Lazy-loaded modals — each is a heavy component (CashDeskModal pulls in
// cash-session forms, ReportsModal pulls in chart libs, RoomsModal/
// TablesModal pull in table/room layouts). Eagerly importing all four
// bundled them into the POS DashboardLayout chunk (~992 KB). They only
// open on click, so deferring their import to first-open cuts the initial
// POS load to ~400 KB. The Suspense fallback is null because the modals
// render in a portal — a brief delay before the overlay appears is
// imperceptible compared to the modal's own open animation.
const CashDeskModal = lazy(() => import("../features/cash/Components/CashDeskModal"));
const ReportsModal = lazy(() => import("../features/reports/Components/ReportsModal"));
const RoomsModal = lazy(() => import("../features/tables/Components/RoomsModal"));
const TablesModal = lazy(() => import("../features/tables/Components/TablesModal"));


function NavIcon({ icon: Icon, badge, onClick, title, className = "", iconClassName = "", disabled = false }) {
    const [hovered, setHovered] = useState(false);
    const [tooltipTop, setTooltipTop] = useState(0);
    const btnRef = useRef(null);

    const handleMouseEnter = () => {
        if (btnRef.current) {
            const rect = btnRef.current.getBoundingClientRect();
            setTooltipTop(rect.top + rect.height / 2);
        }
        setHovered(true);
    };

    return (
        <>
            <button
                ref={btnRef}
                type="button"
                onClick={onClick}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={() => setHovered(false)}
                aria-label={title}
                disabled={disabled}
                className={`relative w-full h-11 flex items-center justify-center text-white/80 hover:text-white hover:bg-white/10 disabled:opacity-60 disabled:pointer-events-none ${className}`}
            >
                <Icon size={19} className={iconClassName} />
                {badge != null && (
                    <span className="absolute top-1 right-3 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] leading-[15px] text-white text-center bg-red-500">
                        {badge}
                    </span>
                )}
            </button>
            {hovered && title && (
                <div
                    className="fixed z-[100] left-14 ml-2 -translate-y-1/2 px-2.5 py-1.5 rounded-md bg-gray-900 text-white text-xs whitespace-nowrap shadow-lg pointer-events-none"
                    style={{ top: tooltipTop }}
                >
                    {title}
                </div>
            )}
        </>
    );
}

function PosSidebar({ onLogout }) {
    const navigate = useNavigate();
    const { theme, toggleTheme } = useTheme();
    const user = useAuthStore((state) => state.user);
    const terminalConfig = useAuthStore((state) => state.terminalConfig);
    const setTerminalConfig = useAuthStore((state) => state.setTerminalConfig);
    const terminalNumber = terminalConfig?.terminalNumber ?? terminalConfig?.terminal_number ??1;
    const userTitle = user ? `${user.fullname || user.login}${user.admin ? " | Administrator" : ""}` : "User";
    const [cashDeskOpen, setCashDeskOpen] = useState(false);
    const [reportsOpen, setReportsOpen] = useState(false);
    const [roomsOpen, setRoomsOpen] = useState(false);
    // The classic POS has no Rooms entry while the Hotel module is off.
    const hotelEnabled = useHotelEnabled();
    const [tablesOpen, setTablesOpen] = useState(false);
    const cashSessionOpen = usePosStore((state) => state.cashSessionOpen);
    const setCashSessionOpen = usePosStore((state) => state.setCashSessionOpen);
    const showToast = usePosStore((state) => state.showToast);
    const queryClient = useQueryClient();
    const [syncing, setSyncing] = useState(false);

    
    useEffect(() => {
        initCache().then(() => {
            queryClient.invalidateQueries({ queryKey: ["products"] });
            queryClient.invalidateQueries({ queryKey: ["categories"] });
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    
    useEffect(() => {
        let cancelled = false;
        console.info("[terminal-config-refresh] fetching from takepos/fapi/settings.php...");
        fetchCurrentTerminalConfig()
            .then((fresh) => {
                console.info("[terminal-config-refresh] result:", fresh);
                if (cancelled || !fresh) return;
                setTerminalConfig({ ...useAuthStore.getState().terminalConfig, ...fresh });

                
                const posState = usePosStore.getState();
                const current = posState.customersByPlace[posState.activePlace];
                const activeCart = posState.cartsByPlace[posState.activePlace] || [];
                if (current && fresh.defaultCustomerId && current.id !== fresh.defaultCustomerId) {
                    if (activeCart.length === 0) {
                        console.info("[terminal-config-refresh] active sale is empty — swapping in the new default customer in place", {
                            activePlace: posState.activePlace,
                            oldCustomer: current,
                            newDefaultCustomerId: fresh.defaultCustomerId,
                        });
                        posState.setSelectedCustomer(null);
                    } else {
                        console.info("[terminal-config-refresh] active sale already has products — opening a new sale for the changed default", {
                            activePlace: posState.activePlace,
                            existingCustomer: current,
                            newDefaultCustomerId: fresh.defaultCustomerId,
                        });
                        posState.createNewSale();
                    }
                }
            })
            .catch((err) => {
                console.warn("[terminal-config-refresh] failed:", err.message);
            });
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    
    const handleSyncCache = async () => {
        setSyncing(true);
        showToast("🔄 Syncing data from server...", "info");
        try {
            const result = await refreshCache();
            await Promise.all([
                queryClient.invalidateQueries({ queryKey: ["products"] }),
                queryClient.invalidateQueries({ queryKey: ["categories"] }),
            ]);
            showToast(`✅ Sync complete! ${result.products.length} products, ${result.customers.length} customers`);
        } catch (err) {
            showToast(`❌ Sync failed: ${err.message || "Unknown error"}`);
        } finally {
            setSyncing(false);
        }
    };

    
    useEffect(() => {
        let cancelled = false;
        getActiveSession(terminalNumber)
            .then((res) => {
                if (cancelled) return;
                if (res.success) {
                    setCashSessionOpen(!!res.session);
                    if (!res.session) {
                        setTimeout(() => {
                            if (!cancelled) setCashDeskOpen(true);
                        }, 1000);
                    }
                }
            })
            .catch((err) => {
                if (cancelled) return;
                
                showToast(err.message || "Unable to reach the server", "error");
            });
        return () => {
            cancelled = true;
        };
        
    }, []);

    return (
        <aside className="w-14 bg-[var(--text-navy)] dark:bg-slate-950 dark:border-r dark:border-slate-800 h-full overflow-y-auto shrink-0 flex flex-col">
            <NavIcon icon={Home} title="Home" onClick={() => navigate("/pos")} />
            <NavIcon icon={theme === "dark" ? Sun : Moon} title="Dark/Light Mode" onClick={toggleTheme} />
            <NavIcon icon={Grid3x3} title="Tables" onClick={() => setTablesOpen(true)} />
            {hotelEnabled !== false && <NavIcon icon={BedDouble} title="Rooms" onClick={() => setRoomsOpen(true)} />}
            <NavIcon
                icon={Banknote}
                title={cashSessionOpen ? "Close Cash Desk" : "Open Cash Desk"}
                onClick={() => setCashDeskOpen(true)}
            />
            <NavIcon icon={BarChart2} title="Reports" onClick={() => setReportsOpen(true)} />
            <NavIcon
                icon={RefreshCw}
                title="Sync Data (Refresh Cache)"
                onClick={handleSyncCache}
                iconClassName={syncing ? "animate-spin" : ""}
                disabled={syncing}
            />

            <div className="mt-auto flex flex-col">
                <NavIcon icon={Globe} title={`Backend: ${getApiBaseUrl()}`} />
                <NavIcon icon={Monitor} title={`Terminal ${terminalNumber}`} badge={terminalNumber} />
                <NavIcon icon={Clock} title="Clock In" />
                <NavIcon icon={User} title={userTitle} />
                <NavIcon icon={Power} title="Logout" onClick={onLogout} />
            </div>

            <Suspense fallback={null}>
                <CashDeskModal open={cashDeskOpen} onClose={() => setCashDeskOpen(false)} onLogout={onLogout} />
                <ReportsModal open={reportsOpen} onClose={() => setReportsOpen(false)} />
                <RoomsModal open={roomsOpen} onClose={() => setRoomsOpen(false)} />
                <TablesModal open={tablesOpen} onClose={() => setTablesOpen(false)} />
            </Suspense>
        </aside>
    );
}

export default PosSidebar;
