import { ArchiveIcon, ArchiveRestoreIcon, MoreVerticalIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import ConfirmDialog from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface Props {
  title: string;
  archived: boolean;
  archiveDisabled?: boolean;
  onArchive: () => void;
  onDelete: () => Promise<void>;
}

export function DataSheetManagementMenu({ title, archived, archiveDisabled, onArchive, onDelete }: Props) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger
          render={
            <DropdownMenuTrigger
              render={<Button variant="quiet" size="icon-sm" />}
              aria-label={`More actions for ${title || "Untitled table"}`}
            />
          }
        >
          <MoreVerticalIcon />
        </TooltipTrigger>
        <TooltipContent>More actions</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" sideOffset={2} size="sm">
        <DropdownMenuItem disabled={archiveDisabled} onClick={onArchive}>
          {archived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
          {archived ? "Restore" : "Archive"}
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={() => setConfirmDelete(true)}>
          <Trash2Icon /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete table?"
        description="This permanently deletes the table and all its cells."
        confirmLabel="Delete table"
        cancelLabel="Cancel"
        confirmVariant="destructive"
        onConfirm={onDelete}
      />
    </DropdownMenu>
  );
}
