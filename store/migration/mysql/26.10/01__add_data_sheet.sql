-- data_sheet
CREATE TABLE `data_sheet` (
  `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  `uid` VARCHAR(256) COLLATE utf8mb4_bin NOT NULL UNIQUE,
  `creator_id` INT NOT NULL,
  `created_ts` BIGINT NOT NULL DEFAULT (UNIX_TIMESTAMP()),
  `updated_ts` BIGINT NOT NULL DEFAULT (UNIX_TIMESTAMP()),
  `row_status` VARCHAR(16) COLLATE utf8mb4_bin NOT NULL DEFAULT 'NORMAL' CHECK (`row_status` IN ('NORMAL', 'ARCHIVED')),
  `title` TEXT NOT NULL DEFAULT (''),
  `description` TEXT NOT NULL DEFAULT (''),
  `document` JSON NOT NULL DEFAULT ('{"version":1,"rowCount":100,"columnCount":26,"data":[]}'),
  `revision` BIGINT NOT NULL DEFAULT 1,
  INDEX `idx_data_sheet_creator_state_updated` (`creator_id`, `row_status`, `updated_ts` DESC, `id` DESC),
  FOREIGN KEY (`creator_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
) DEFAULT CHARACTER SET utf8mb4;
