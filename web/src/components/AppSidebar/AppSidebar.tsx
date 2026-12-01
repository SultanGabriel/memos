import { useDirection } from "@base-ui/react/direction-provider";
import {
  ArchiveIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  BellIcon,
  CalendarDaysIcon,
  CompassIcon,
  FileAudioIcon,
  FileTextIcon,
  HouseIcon,
  ImageIcon,
  ListIcon,
  type LucideIcon,
  MapIcon,
  MenuIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PaperclipIcon,
  Table2Icon,
  SearchIcon,
  SquarePenIcon,
  Trash2Icon,
  UserRoundIcon,
} from "lucide-react";
import { type ReactNode, useRef } from "react";
import { Link, useLocation, useMatch } from "react-router-dom";
import { MAP_MEMO_FILTER } from "@/components/MapView/useMapMemos";
import { MemoDetailSidebar } from "@/components/MemoDetailSidebar";
import MemoDisplaySettingMenu from "@/components/MemoDisplaySettingMenu";
import { DEFAULT_SETTING_SECTION, SETTINGS_SECTIONS } from "@/components/Settings/settingSections";
import StatisticsView from "@/components/StatisticsView";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { type AttachmentSection, type InboxFilter, useAppSidebar } from "@/contexts/AppSidebarContext";
import { useAuth } from "@/contexts/AuthContext";
import { useGlobalMemoEditor } from "@/contexts/GlobalMemoEditorContext";
import { useInstance } from "@/contexts/InstanceContext";
import { useSpaceContext } from "@/contexts/SpaceContext";
import { useAttachmentLibraryStats } from "@/hooks/useAttachmentLibrary";
import useCurrentUser from "@/hooks/useCurrentUser";
import { useFilteredMemoStats } from "@/hooks/useFilteredMemoStats";
import useMediaQuery from "@/hooks/useMediaQuery";
import { useNotifications } from "@/hooks/useUserQueries";
import { combineCELFilters } from "@/lib/cel-filter";
import { cn } from "@/lib/utils";
import { collectionNavigationPath, collectionPathForLocation, resolveCollectionRoute, ROUTES, TABLE_DETAIL_ROUTE_PATTERN } from "@/router/routes";
import { User_Role, UserNotification_Status } from "@/types/proto/api/user_service_pb";
import { useTranslate } from "@/utils/i18n";
import CommonSidebarContent from "./CommonSidebarContent";
import { getSidebarRouteKind } from "./routes";
import SidebarRow, { SIDEBAR_ROW_CLASSES, SIDEBAR_ROW_FOCUS_CLASSES, SidebarRowIconSlot, sidebarRowStateClasses } from "./SidebarRow";
import SidebarSection, { SIDEBAR_SECTION_STACK_CLASSES } from "./SidebarSection";
import SidebarSectionHeader from "./SidebarSectionHeader";
import SpaceSwitcher from "./SpaceSwitcher";
import {
  SIDEBAR_LEADING_SLOT_CLASSES,
  SIDEBAR_NAV_LEADING_SLOT_CLASSES,
  SIDEBAR_RAIL_CLASSES,
  sidebarSurfaceVariants,
} from "./sidebar-layout";
import TagsSection from "./TagsSection";
import ViewsSection from "./ViewsSection";

const NewMemoAction = ({ onClick }: { onClick: () => void }) => {
  const t = useTranslate();
  const label = t("editor.new-memo");

  return (
    <Tooltip>
      <TooltipTrigger render={<Button variant="outline" size="icon-compact" onClick={onClick} aria-label={label} data-new-memo-trigger />}>
        <SquarePenIcon className="size-4" strokeWidth={1.8} />
      </TooltipTrigger>
      <TooltipContent side="top">{label}</TooltipContent>
    </Tooltip>
  );
};

/** The calendar is its own month view, so its sidebar narrows by view and tag but skips the heatmap. */
const CollectionSidebarContent = ({
  context,
  showStatistics = true,
  scopeFilter,
  afterStatistics,
}: {
  context: "home" | "explore" | "archived";
  showStatistics?: boolean;
  /** A page that can only show part of the collection counts that part, so a tag never promises memos the page cannot show. */
  scopeFilter?: string;
  afterStatistics?: ReactNode;
}) => {
  const t = useTranslate();
  const currentUser = useCurrentUser();
  const { memoFilter, selectedSpaceName, creatorUsername } = useSpaceContext();
  const md = useMediaQuery("md");
  const { mobileOpen, setMobileOpen } = useAppSidebar();
  const { isInitialized: authInitialized } = useAuth();
  const { isInitialized: instanceInitialized } = useInstance();
  // User-level collections stay aligned with their unscoped feeds even when a Space is remembered.
  const isUserLevelCollection = context === "archived";
  const collectionFilter = isUserLevelCollection ? undefined : memoFilter;
  const statsFilter = scopeFilter ? combineCELFilters(collectionFilter, scopeFilter) : collectionFilter;
  const { statistics, tags } = useFilteredMemoStats({
    context: context === "archived" ? "archived" : "collection",
    filter: statsFilter,
    enabled: authInitialized && instanceInitialized && (md || mobileOpen),
  });

  const tagStateScope = isUserLevelCollection ? context : `${creatorUsername ?? "all"}${selectedSpaceName ? `:${selectedSpaceName}` : ""}`;

  return (
    <div className={SIDEBAR_SECTION_STACK_CLASSES}>
      {showStatistics && (
        <SidebarSection ariaLabel={t("common.statistics")}>
          <StatisticsView statisticsData={statistics} onDateSelect={() => setMobileOpen(false)} />
        </SidebarSection>
      )}
      {afterStatistics}
      {/* Every collection route narrows the same way: views (yours, so signed-in only), days, tags. */}
      {currentUser && <ViewsSection />}
      <TagsSection tagCount={tags} scope={tagStateScope} onSelect={() => setMobileOpen(false)} />
    </div>
  );
};

const AttachmentsSidebarContent = () => {
  const t = useTranslate();
  const currentUser = useCurrentUser();
  const { memoFilter, selectedSpaceName, creatorUsername } = useSpaceContext();
  const { attachmentSection, setAttachmentSection, setMobileOpen } = useAppSidebar();
  const { isComplete, stats } = useAttachmentLibraryStats(memoFilter);
  const total = stats.media + stats.documents + stats.audio;
  const rows: Array<{ value: AttachmentSection; icon: LucideIcon; label: string; count?: number }> = [
    { value: "all", icon: ListIcon, label: t("common.all"), count: isComplete ? total : undefined },
    { value: "media", icon: ImageIcon, label: t("attachment-library.tabs.media"), count: isComplete ? stats.media : undefined },
    { value: "audio", icon: FileAudioIcon, label: t("attachment-library.tabs.audio"), count: isComplete ? stats.audio : undefined },
    {
      value: "documents",
      icon: FileTextIcon,
      label: t("attachment-library.tabs.documents"),
      count: isComplete ? stats.documents : undefined,
    },
  ];
  // Unlinked uploads do not belong to any Space, so "Unused" is only a Memos-level collection.
  if (!selectedSpaceName && (!creatorUsername || creatorUsername === currentUser?.username)) {
    rows.push({
      value: "unused",
      icon: Trash2Icon,
      label: t("attachment-library.labels.unused"),
      count: isComplete ? stats.unused : undefined,
    });
  }
  return (
    <SidebarSection label={t("common.attachments")}>
      {rows.map((row) => (
        <SidebarRow
          key={row.value}
          state={attachmentSection === row.value ? "current" : "idle"}
          icon={row.icon}
          label={row.label}
          count={row.count}
          onClick={() => {
            setAttachmentSection(row.value);
            setMobileOpen(false);
          }}
        />
      ))}
    </SidebarSection>
  );
};

const InboxSidebarContent = () => {
  const t = useTranslate();
  const { inboxFilter, setInboxFilter, setMobileOpen } = useAppSidebar();
  const { data: notifications = [] } = useNotifications();
  const rows: Array<{ value: InboxFilter; icon: LucideIcon; label: string; count: number }> = [
    { value: "all", icon: ListIcon, label: t("common.all"), count: notifications.length },
    {
      value: "unread",
      icon: BellIcon,
      label: t("inbox.unread"),
      count: notifications.filter((item) => item.status === UserNotification_Status.UNREAD).length,
    },
    {
      value: "archived",
      icon: ArchiveIcon,
      label: t("common.archived"),
      count: notifications.filter((item) => item.status === UserNotification_Status.ARCHIVED).length,
    },
  ];
  return (
    <SidebarSection label={t("common.inbox")}>
      {rows.map((row) => (
        <SidebarRow
          key={row.value}
          state={inboxFilter === row.value ? "current" : "idle"}
          icon={row.icon}
          label={row.label}
          count={row.count}
          onClick={() => {
            setInboxFilter(row.value);
            setMobileOpen(false);
          }}
        />
      ))}
    </SidebarSection>
  );
};

const SettingsSidebarContent = () => {
  const t = useTranslate();
  const location = useLocation();
  const user = useCurrentUser();
  const { setMobileOpen } = useAppSidebar();
  const isHost = user?.role === User_Role.ADMIN;
  const currentSection = location.hash.slice(1) || DEFAULT_SETTING_SECTION;
  const basic = SETTINGS_SECTIONS.filter((section) => section.scope === "basic");
  const admin = SETTINGS_SECTIONS.filter((section) => section.scope === "admin");
  const renderSections = (sections: typeof SETTINGS_SECTIONS) =>
    sections.map((section) => (
      <Link
        key={section.key}
        to={`${ROUTES.SETTING}#${section.key}`}
        onClick={() => setMobileOpen(false)}
        className={cn(SIDEBAR_ROW_CLASSES, sidebarRowStateClasses(currentSection === section.key ? "current" : "idle"))}
      >
        <SidebarRowIconSlot icon={section.icon} />
        <span className="truncate">{t(section.labelKey)}</span>
      </Link>
    ));
  return (
    <div className={SIDEBAR_SECTION_STACK_CLASSES}>
      <SidebarSection label={t("common.basic")}>{renderSections(basic)}</SidebarSection>
      {isHost && <SidebarSection label={t("common.admin")}>{renderSections(admin)}</SidebarSection>}
    </div>
  );
};

const MemoDetailSidebarContent = () => {
  const { memoDetail, closeMobileThen } = useAppSidebar();
  if (!memoDetail) return null;
  const runAndClose = (action: (() => void) | undefined) => (action ? () => closeMobileThen(action) : undefined);
  return (
    <MemoDetailSidebar
      memo={memoDetail.memo}
      parentMemo={memoDetail.parentMemo}
      parentStatus={memoDetail.parentStatus}
      onParentRetry={memoDetail.onParentRetry}
      parentPage={memoDetail.from}
      commentCount={memoDetail.commentCount}
      forceReadonly={memoDetail.readonly}
      contentHidden={memoDetail.contentHidden}
      onEdit={runAndClose(memoDetail.onEdit)}
      onCommentsOpen={runAndClose(memoDetail.onCommentsOpen)}
      onCommentCreate={runAndClose(memoDetail.onCommentCreate)}
      onShareImageOpen={runAndClose(memoDetail.onShareImageOpen)}
      className="pb-2"
    />
  );
};

const RouteSidebarContent = ({ collectionNavigation }: { collectionNavigation?: ReactNode }) => {
  const location = useLocation();
  const kind = getSidebarRouteKind(location.pathname);
  if (kind === "home" || kind === "archived" || kind === "explore") {
    return <CollectionSidebarContent context={kind} afterStatistics={collectionNavigation} />;
  }
  if (kind === "views") return <ViewsSection manageActive />;
  if (kind === "calendar") return <CollectionSidebarContent context="home" afterStatistics={collectionNavigation} />;
  if (kind === "map") return <CollectionSidebarContent context="home" showStatistics={false} scopeFilter={MAP_MEMO_FILTER} />;
  if (kind === "attachments") return <AttachmentsSidebarContent />;
  if (kind === "inbox") return <InboxSidebarContent />;
  if (kind === "settings") return <SettingsSidebarContent />;
  if (kind === "memo") return <MemoDetailSidebarContent />;
  if (kind === "common") return <CommonSidebarContent />;
  return null;
};

const NAV_DESTINATIONS = [
  { kind: "home", group: "primary", labelKey: "common.home", pathname: ROUTES.HOME, icon: HouseIcon, signedInOnly: true },
  { kind: "explore", group: "primary", labelKey: "common.explore", pathname: ROUTES.EXPLORE, icon: CompassIcon, signedInOnly: false },
  { kind: "tables", group: "primary", labelKey: "common.tables", pathname: ROUTES.TABLES, icon: Table2Icon, signedInOnly: true },
  { kind: "calendar", group: "secondary", labelKey: "common.calendar", pathname: ROUTES.CALENDAR, icon: CalendarDaysIcon, signedInOnly: false },
  { kind: "map", group: "secondary", labelKey: "common.map", pathname: ROUTES.MAP, icon: MapIcon, signedInOnly: false },
  {
    kind: "attachments",
    group: "secondary",
    labelKey: "common.attachments",
    pathname: ROUTES.ATTACHMENTS,
    icon: PaperclipIcon,
    signedInOnly: true,
  },
  { kind: "inbox", group: "secondary", labelKey: "common.inbox", pathname: ROUTES.INBOX, icon: BellIcon, signedInOnly: true },
  { kind: "archived", group: "secondary", labelKey: "common.archived", pathname: ROUTES.ARCHIVED, icon: ArchiveIcon, signedInOnly: true },
] as const;

interface NavPillProps {
  label: string;
  icon: LucideIcon;
  /** A link when set; otherwise a button that runs `onClick`. */
  to?: string;
  onClick?: () => void;
  active?: boolean;
  compact: boolean;
  iconOnly?: boolean;
}

const NavPill = ({ label, icon: Icon, to, onClick, active = false, compact, iconOnly = false }: NavPillProps) => {
  const { setMobileOpen } = useAppSidebar();
  const hideLabel = compact || iconOnly;
  const props = {
    onClick: () => {
      setMobileOpen(false);
      onClick?.();
    },
    "aria-label": label,
    "aria-current": active ? ("page" as const) : undefined,
    className: cn(
      hideLabel
        ? cn(sidebarSurfaceVariants({ role: "navPill" }), SIDEBAR_ROW_FOCUS_CLASSES, iconOnly && "w-full justify-center")
        : SIDEBAR_ROW_CLASSES,
      sidebarRowStateClasses(active ? "current" : "idle"),
    ),
  };
  return (
    <Tooltip disabled={!hideLabel}>
      <TooltipTrigger render={to ? <Link to={to} {...props} /> : <button type="button" {...props} />}>
        <span className={SIDEBAR_NAV_LEADING_SLOT_CLASSES} aria-hidden="true">
          <Icon className="size-4 opacity-75" strokeWidth={1.8} />
        </span>
        {!hideLabel && (
          <span aria-hidden="true" className="truncate">
            {label}
          </span>
        )}
      </TooltipTrigger>
      <TooltipContent side="inline-end">{label}</TooltipContent>
    </Tooltip>
  );
};

const GlobalNavigation = ({ compact, onToggleCompact, embedded = false }: { compact: boolean; onToggleCompact?: () => void; embedded?: boolean }) => {
  const t = useTranslate();
  const timelineRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const currentUser = useCurrentUser();
  const { setQuickFindOpen } = useAppSidebar();
  const routeKind = getSidebarRouteKind(location.pathname);
  const destinations = NAV_DESTINATIONS.filter((destination) => currentUser || !destination.signedInOnly);
  const primaryDestinations = destinations.filter((destination) => destination.group === "primary");
  const secondaryDestinations = destinations.filter((destination) => destination.group === "secondary");
  const ToggleIcon = compact ? PanelLeftOpenIcon : PanelLeftCloseIcon;
  const toggleLabel = compact ? t("common.expand-sidebar") : t("common.collapse-sidebar");
  const filter = resolveCollectionRoute(location.pathname).isCollection ? new URLSearchParams(location.search).get("filter") : null;
  const navigationPath = (pathname: string) => {
    if (pathname === ROUTES.HOME || pathname === ROUTES.EXPLORE) {
      const target = collectionPathForLocation(pathname, location.pathname);
      return filter ? `${target}?${new URLSearchParams({ filter })}` : target;
    }
    if (pathname === ROUTES.MAP || pathname === ROUTES.CALENDAR || pathname === ROUTES.ATTACHMENTS) {
      return collectionNavigationPath(pathname, location, currentUser?.username);
    }
    return pathname;
  };
  const renderDestination = (destination: (typeof NAV_DESTINATIONS)[number], iconOnly = false) => {
    const active = destination.kind === routeKind;
    const showDisplay = active && !compact && !iconOnly && (destination.kind === "home" || destination.kind === "explore");
    return (
      <div
        key={destination.kind}
        ref={showDisplay ? timelineRef : undefined}
        className={cn(
          "min-w-0",
          showDisplay && "flex items-center rounded-md bg-sidebar-accent text-sidebar-accent-foreground",
        )}
      >
        <NavPill
          to={navigationPath(destination.pathname)}
          label={t(destination.labelKey)}
          icon={destination.icon}
          active={active}
          compact={compact}
          iconOnly={iconOnly}
        />
        {showDisplay && <MemoDisplaySettingMenu anchor={timelineRef} />}
      </div>
    );
  };
  const toggleAction = onToggleCompact ? (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size={compact ? "icon-compact" : "icon-sm"}
            onClick={onToggleCompact}
            aria-label={toggleLabel}
            aria-expanded={!compact}
          />
        }
      >
        <ToggleIcon className="rtl:rotate-180" />
      </TooltipTrigger>
      <TooltipContent side="inline-end">{toggleLabel}</TooltipContent>
    </Tooltip>
  ) : null;

  return (
    <TooltipProvider>
      <nav
        className={cn(compact ? "min-h-0 overflow-y-auto" : cn("shrink-0", !embedded && SIDEBAR_RAIL_CLASSES))}
        aria-label={t("common.browse")}
      >
        {!compact && <SidebarSectionHeader action={toggleAction}>{t("common.browse")}</SidebarSectionHeader>}
        {compact ? (
          <div className="flex flex-col items-center gap-0.5">
            {toggleAction}
            {destinations.map((destination) => renderDestination(destination))}
            <NavPill label={t("common.search")} icon={SearchIcon} onClick={() => setQuickFindOpen(true)} compact />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-0.5">
              {primaryDestinations.map((destination) => renderDestination(destination))}
              <NavPill label={t("common.search")} icon={SearchIcon} onClick={() => setQuickFindOpen(true)} compact={false} />
            </div>
            {secondaryDestinations.length > 0 && (
              <div className="mt-1 grid auto-cols-fr grid-flow-col gap-0.5 border-t border-border/70 pt-1">
                {secondaryDestinations.map((destination) => renderDestination(destination, true))}
              </div>
            )}
          </>
        )}
      </nav>
    </TooltipProvider>
  );
};

interface AppSidebarProps {
  className?: string;
  hostsTableDetails?: boolean;
  compact?: boolean;
  onToggleCompact?: () => void;
}

const AppSidebar = ({ className, hostsTableDetails = true, compact = false, onToggleCompact }: AppSidebarProps) => {
  const t = useTranslate();
  const location = useLocation();
  const currentUser = useCurrentUser();
  const { setMobileOpen, setTableSidebarHost } = useAppSidebar();
  const isTableDetail = Boolean(useMatch(TABLE_DETAIL_ROUTE_PATTERN));
  const routeKind = getSidebarRouteKind(location.pathname);
  const usesCollectionLayout = routeKind === "home" || routeKind === "explore" || routeKind === "archived" || routeKind === "calendar";
  const { canOpen: canCompose, openEditor } = useGlobalMemoEditor();
  return (
    <aside className={cn("flex h-full w-full select-none flex-col bg-sidebar pt-2 text-sidebar-foreground", className)}>
      {(!usesCollectionLayout || compact) && <GlobalNavigation compact={compact} onToggleCompact={onToggleCompact} />}
      {compact ? null : isTableDetail ? (
        <>
          <div className={cn("mt-2 border-t border-border/70 pt-2", SIDEBAR_RAIL_CLASSES)}>
            <Button
              variant="ghost"
              size="sm"
              nativeButton={false}
              render={<Link to={ROUTES.TABLES} />}
              onClick={() => setMobileOpen(false)}
            >
              <ArrowLeftIcon className="rtl:rotate-180" /> Back to Tables
            </Button>
          </div>
          <div ref={hostsTableDetails ? setTableSidebarHost : undefined} className="flex min-h-0 flex-1 flex-col" />
        </>
      ) : (
        <>
          {!usesCollectionLayout && <div className="mx-3 mt-2 border-t border-border/70" />}
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overflow-x-hidden pb-3 [scrollbar-width:thin]",
              !usesCollectionLayout && "pt-2",
              SIDEBAR_RAIL_CLASSES,
            )}
          >
            <RouteSidebarContent
              collectionNavigation={
                usesCollectionLayout ? <GlobalNavigation compact={false} onToggleCompact={onToggleCompact} embedded /> : undefined
              }
            />
          </div>
        </>
      )}
      <div className="mt-auto shrink-0">
        {(!compact || canCompose) && (
          <footer
            className={cn(
              "flex shrink-0 items-center",
              compact ? "justify-center py-2" : cn("h-13 justify-between gap-2", SIDEBAR_RAIL_CLASSES),
            )}
          >
            {!compact && <SpaceSwitcher className="min-w-0" size="header" />}
            {canCompose && <NewMemoAction onClick={openEditor} />}
          </footer>
        )}
        {!currentUser && (
          <footer className="shrink-0 border-t border-border/70">
            {compact ? (
              <div className="flex justify-center py-1">
                <NavPill compact label={t("common.sign-in-to-memos")} icon={UserRoundIcon} to={ROUTES.AUTH} />
              </div>
            ) : (
              <Link
                to={ROUTES.AUTH}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  sidebarSurfaceVariants({ role: "account" }),
                  "group text-[13px] font-medium text-foreground transition-colors hover:bg-sidebar-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50",
                )}
              >
                <span className={SIDEBAR_LEADING_SLOT_CLASSES}>
                  <UserRoundIcon className="me-auto size-4 text-muted-foreground" strokeWidth={1.8} />
                </span>
                <span data-sidebar-label className="min-w-0 flex-1 truncate">
                  {t("common.sign-in-to-memos")}
                </span>
                <ArrowRightIcon
                  data-sidebar-trailing
                  className="size-3.5 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5"
                  strokeWidth={1.8}
                />
              </Link>
            )}
          </footer>
        )}
      </div>
    </aside>
  );
};

export const MobileAppHeader = () => {
  const { setMobileOpen } = useAppSidebar();
  return (
    <header className="sticky top-0 z-20 flex h-12 w-full shrink-0 items-center justify-start gap-1 border-b border-border/70 bg-background/90 px-2 backdrop-blur-md md:hidden">
      <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)} aria-label="Open navigation" data-mobile-navigation-trigger>
        <MenuIcon className="size-[18px]" />
      </Button>
      <SpaceSwitcher className="max-w-[12rem]" size="md" />
    </header>
  );
};

export const MobileAppSidebar = ({ hostsTableDetails }: { hostsTableDetails: boolean }) => {
  const direction = useDirection();
  const { mobileOpen, setMobileOpen, completeMobileClose } = useAppSidebar();
  return (
    <Sheet open={mobileOpen} onOpenChange={setMobileOpen} onOpenChangeComplete={completeMobileClose}>
      <SheetContent
        side={direction === "rtl" ? "right" : "left"}
        className="w-[min(18rem,calc(100vw-2rem))] gap-0 border-border p-0 shadow-2xl [&>[data-slot=sheet-close]]:sr-only"
      >
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <AppSidebar hostsTableDetails={hostsTableDetails} />
      </SheetContent>
    </Sheet>
  );
};

export default AppSidebar;
