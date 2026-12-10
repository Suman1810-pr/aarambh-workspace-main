-- CreateTable
CREATE TABLE `TimeCategory` (
    `id` CHAR(26) NOT NULL,
    `key` VARCHAR(64) NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `isProductive` BOOLEAN NOT NULL DEFAULT true,
    `requiresTask` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `TimeCategory_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimerSession` (
    `id` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `taskId` CHAR(26) NULL,
    `timeCategoryId` CHAR(26) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `activeSlot` INTEGER NULL,
    `startedAt` DATETIME(3) NOT NULL,
    `endedAt` DATETIME(3) NULL,
    `autoStopped` BOOLEAN NOT NULL DEFAULT false,
    `confirmedEndAt` DATETIME(3) NULL,
    `description` TEXT NULL,
    `exceptionGrantedById` CHAR(26) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TimerSession_employeeId_status_idx`(`employeeId`, `status`),
    INDEX `TimerSession_taskId_idx`(`taskId`),
    UNIQUE INDEX `TimerSession_employeeId_activeSlot_key`(`employeeId`, `activeSlot`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimerSegment` (
    `id` CHAR(26) NOT NULL,
    `timerSessionId` CHAR(26) NOT NULL,
    `startedAt` DATETIME(3) NOT NULL,
    `endedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TimerSegment_timerSessionId_idx`(`timerSessionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Timesheet` (
    `id` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `weekStart` DATE NOT NULL,
    `status` VARCHAR(32) NOT NULL DEFAULT 'draft',
    `submittedAt` DATETIME(3) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Timesheet_status_idx`(`status`),
    UNIQUE INDEX `Timesheet_employeeId_weekStart_key`(`employeeId`, `weekStart`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `TimesheetEntry` (
    `id` CHAR(26) NOT NULL,
    `timesheetId` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `workDate` DATE NOT NULL,
    `taskId` CHAR(26) NULL,
    `timeCategoryId` CHAR(26) NOT NULL,
    `timerSessionId` CHAR(26) NULL,
    `startAt` DATETIME(3) NOT NULL,
    `endAt` DATETIME(3) NOT NULL,
    `durationHours` DECIMAL(7, 2) NOT NULL,
    `source` VARCHAR(32) NOT NULL,
    `manualReason` VARCHAR(512) NULL,
    `description` TEXT NULL,
    `revisionNo` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `TimesheetEntry_timesheetId_idx`(`timesheetId`),
    INDEX `TimesheetEntry_employeeId_workDate_idx`(`employeeId`, `workDate`),
    INDEX `TimesheetEntry_timerSessionId_idx`(`timerSessionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `TimerSession` ADD CONSTRAINT `TimerSession_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimerSession` ADD CONSTRAINT `TimerSession_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimerSession` ADD CONSTRAINT `TimerSession_timeCategoryId_fkey` FOREIGN KEY (`timeCategoryId`) REFERENCES `TimeCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimerSession` ADD CONSTRAINT `TimerSession_exceptionGrantedById_fkey` FOREIGN KEY (`exceptionGrantedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimerSegment` ADD CONSTRAINT `TimerSegment_timerSessionId_fkey` FOREIGN KEY (`timerSessionId`) REFERENCES `TimerSession`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Timesheet` ADD CONSTRAINT `Timesheet_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimesheetEntry` ADD CONSTRAINT `TimesheetEntry_timesheetId_fkey` FOREIGN KEY (`timesheetId`) REFERENCES `Timesheet`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimesheetEntry` ADD CONSTRAINT `TimesheetEntry_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimesheetEntry` ADD CONSTRAINT `TimesheetEntry_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimesheetEntry` ADD CONSTRAINT `TimesheetEntry_timeCategoryId_fkey` FOREIGN KEY (`timeCategoryId`) REFERENCES `TimeCategory`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TimesheetEntry` ADD CONSTRAINT `TimesheetEntry_timerSessionId_fkey` FOREIGN KEY (`timerSessionId`) REFERENCES `TimerSession`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

