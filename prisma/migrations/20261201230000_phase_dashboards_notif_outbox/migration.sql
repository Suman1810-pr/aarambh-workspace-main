-- NotificationOutbox + dashboard/report indexes

CREATE TABLE `NotificationOutbox` (
    `id` CHAR(26) NOT NULL,
    `notificationId` CHAR(26) NOT NULL,
    `channel` VARCHAR(32) NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'pending',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `lastError` TEXT NULL,
    `dedupeKey` VARCHAR(191) NOT NULL,
    `payload` JSON NULL,
    `deliveredAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `NotificationOutbox_dedupeKey_key`(`dedupeKey`),
    INDEX `NotificationOutbox_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `NotificationOutbox_notificationId_idx`(`notificationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `NotificationOutbox` ADD CONSTRAINT `NotificationOutbox_notificationId_fkey` FOREIGN KEY (`notificationId`) REFERENCES `Notification`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX `Notification_userId_readAt_createdAt_idx` ON `Notification`(`userId`, `readAt`, `createdAt`);

CREATE INDEX `Task_departmentId_status_currentDeadline_idx` ON `Task`(`departmentId`, `status`, `currentDeadline`);

CREATE INDEX `Timesheet_status_weekStart_idx` ON `Timesheet`(`status`, `weekStart`);

CREATE INDEX `LeaveApplication_status_startDate_idx` ON `LeaveApplication`(`status`, `startDate`);
