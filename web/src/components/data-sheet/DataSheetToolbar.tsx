import { ChevronDownIcon, DownloadIcon, PaletteIcon, PrinterIcon, Redo2Icon, Undo2Icon } from "lucide-react";
import type { MouseEventHandler, ReactNode } from "react";
import SidebarSection from "@/components/AppSidebar/SidebarSection";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const DATA_SHEET_THEMES = {
  system: "App colors",
  paper: "Paper",
  slate: "Slate",
} as const;

export type DataSheetTheme = keyof typeof DATA_SHEET_THEMES;
export type DataSheetDownload = "csv" | "json" | "xlsx";

interface ToolbarProps {
  canUndo: boolean;
  canRedo: boolean;
  onActionMouseDown: MouseEventHandler<HTMLElement>;
  onUndo: () => void;
  onRedo: () => void;
}

export function DataSheetToolbar({ canUndo, canRedo, onActionMouseDown, onUndo, onRedo }: ToolbarProps) {
  return (
    <div role="group" aria-label="Grid editing" className="flex items-center gap-1">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button variant="ghost" size="icon-sm" aria-label="Undo" disabled={!canUndo} onMouseDown={onActionMouseDown} onClick={onUndo} />
          }
        >
          <Undo2Icon />
        </TooltipTrigger>
        <TooltipContent>Undo</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button variant="ghost" size="icon-sm" aria-label="Redo" disabled={!canRedo} onMouseDown={onActionMouseDown} onClick={onRedo} />
          }
        >
          <Redo2Icon />
        </TooltipTrigger>
        <TooltipContent>Redo</TooltipContent>
      </Tooltip>
    </div>
  );
}

interface ActionsProps {
  ready: boolean;
  theme: DataSheetTheme;
  onThemeChange: (theme: DataSheetTheme) => void;
  onDownload: (format: DataSheetDownload) => void;
  onPrint: () => void;
  children: ReactNode;
}

export function DataSheetActions({ ready, theme, onThemeChange, onDownload, onPrint, children }: ActionsProps) {
  return (
    <SidebarSection label="Table actions" ariaLabel="Table actions">
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="quiet" size="sm" className="w-full justify-start" />} disabled={!ready}>
          <DownloadIcon /> Download <ChevronDownIcon className="ms-auto text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" size="sm">
          {(["csv", "json", "xlsx"] as const).map((format) => (
            <DropdownMenuItem key={format} onClick={() => onDownload(format)}>
              {format.toUpperCase()}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button variant="quiet" size="sm" className="w-full justify-start" disabled={!ready} onClick={onPrint}>
        <PrinterIcon /> Print
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="quiet" size="sm" className="w-full justify-start" />}>
          <PaletteIcon /> Theme
          <span className="ms-auto truncate text-xs text-muted-foreground">{DATA_SHEET_THEMES[theme]}</span>
          <ChevronDownIcon className="text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" size="sm">
          <DropdownMenuRadioGroup value={theme} onValueChange={(value) => onThemeChange(value as DataSheetTheme)}>
            {(Object.keys(DATA_SHEET_THEMES) as DataSheetTheme[]).map((value) => (
              <DropdownMenuRadioItem key={value} value={value}>
                {DATA_SHEET_THEMES[value]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {children}
    </SidebarSection>
  );
}
