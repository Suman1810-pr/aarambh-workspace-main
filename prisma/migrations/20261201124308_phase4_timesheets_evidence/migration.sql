-- CreateTable
CREATE TABLE `TimesheetApproval` (
    `id` CHAR(26) NOT NULL,
    `timesheetId` CHAR(26) NOT NULL,
    `action` VARCHAR(64) NOT NULL,
    `actorId` CHAR(26) NOT NULL,
    `comment` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TimesheetApproval_timesheetId_createdAt_idx`(`timesheetId`, `createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimesheetEntryRevision` (
    `id` CHAR(26) NOT NULL,
    `entryId` CHAR(26) NOT NULL,
    `revisionNo` INTEGER NOT NULL,
    `before` JSON NOT NULL,
    `after` JSON NOT NULL,
    `reason` TEXT NOT NULL,
    `changedById` CHAR(26) NOT NULL,
    `approvedById` CHAR(26) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TimesheetEntryRevision_entryId_idx`(`entryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `EvidenceItem` (
    `id` CHAR(26) NOT NULL,
    `taskId` CHAR(26) NOT NULL,
    `cycleNo` INTEGER NOT NULL DEFAULT 1,
    `type` VARCHAR(32) NOT NULL,
    `fileAssetId` CHAR(26) NULL,
    `url` VARCHAR(1024) NULL,
    `addedById` CHAR(26) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `EvidenceItem_taskId_cycleNo_idx`(`taskId`, `cycleNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `TimesheetApproval` ADD CONSTRAINT `TimesheetApproval_timesheetId_fkey` FOREIGN KEY (`timesheetId`) REFERENCES `Timesheet`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimesheetApproval` ADD CONSTRAINT `TimesheetApproval_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimesheetEntryRevision` ADD CONSTRAINT `TimesheetEntryRevision_entryId_fkey` FOREIGN KEY (`entryId`) REFERENCES `TimesheetEntry`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimesheetEntryRevision` ADD CONSTRAINT `TimesheetEntryRevision_changedById_fkey` FOREIGN KEY (`changedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimesheetEntryRevision` ADD CONSTRAINT `TimesheetEntryRevision_approvedById_fkey` FOREIGN KEY (`approvedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EvidenceItem` ADD CONSTRAINT `EvidenceItem_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EvidenceItem` ADD CONSTRAINT `EvidenceItem_fileAssetId_fkey` FOREIGN KEY (`fileAssetId`) REFERENCES `FileAsset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `EvidenceItem` ADD CONSTRAINT `EvidenceItem_addedById_fkey` FOREIGN KEY (`addedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

