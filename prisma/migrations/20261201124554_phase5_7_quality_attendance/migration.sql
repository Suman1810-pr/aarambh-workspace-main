-- CreateTable
CREATE TABLE `QualityCriterion` (
    `id` CHAR(26) NOT NULL,
    `departmentId` CHAR(26) NULL,
    `designationId` CHAR(26) NULL,
    `name` VARCHAR(160) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `QualityCriterion_departmentId_isActive_idx`(`departmentId`, `isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `QualityReview` (
    `id` CHAR(26) NOT NULL,
    `taskId` CHAR(26) NOT NULL,
    `cycleNo` INTEGER NOT NULL,
    `reviewerId` CHAR(26) NOT NULL,
    `decision` VARCHAR(32) NOT NULL,
    `overallStars` DECIMAL(7, 2) NOT NULL,
    `overallScore` DECIMAL(5, 2) NOT NULL,
    `isFirstPass` BOOLEAN NOT NULL DEFAULT true,
    `feedback` TEXT NULL,
    `submittedAt` DATETIME(3) NOT NULL,
    `reviewedAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `QualityReview_reviewerId_idx`(`reviewerId`),
    UNIQUE INDEX `QualityReview_taskId_cycleNo_key`(`taskId`, `cycleNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `QualityReviewScore` (
    `reviewId` CHAR(26) NOT NULL,
    `criterionId` CHAR(26) NOT NULL,
    `stars` INTEGER NOT NULL,

    PRIMARY KEY (`reviewId`, `criterionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReworkRecord` (
    `id` CHAR(26) NOT NULL,
    `reviewId` CHAR(26) NOT NULL,
    `taskId` CHAR(26) NOT NULL,
    `reason` TEXT NOT NULL,
    `employeeCaused` BOOLEAN NOT NULL DEFAULT true,
    `causeOverriddenById` CHAR(26) NULL,
    `overrideJustification` TEXT NULL,
    `requestedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `resubmittedAt` DATETIME(3) NULL,
    `reworkHours` DECIMAL(7, 2) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ReworkRecord_reviewId_key`(`reviewId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ReworkAttribution` (
    `reworkRecordId` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,

    PRIMARY KEY (`reworkRecordId`, `employeeId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Attendance` (
    `id` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `workDate` DATE NOT NULL,
    `checkInAt` DATETIME(3) NULL,
    `checkOutAt` DATETIME(3) NULL,
    `workedHours` DECIMAL(7, 2) NULL,
    `status` VARCHAR(32) NOT NULL,
    `lateMinutes` INTEGER NOT NULL DEFAULT 0,
    `missingCheckout` BOOLEAN NOT NULL DEFAULT false,
    `policyId` CHAR(26) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Attendance_workDate_idx`(`workDate`),
    UNIQUE INDEX `Attendance_employeeId_workDate_key`(`employeeId`, `workDate`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeaveType` (
    `id` CHAR(26) NOT NULL,
    `key` VARCHAR(64) NOT NULL,
    `isPaid` BOOLEAN NOT NULL DEFAULT true,
    `halfDayAllowed` BOOLEAN NOT NULL DEFAULT true,
    `documentRequired` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `LeaveType_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeaveApplication` (
    `id` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `leaveTypeId` CHAR(26) NOT NULL,
    `startDate` DATE NOT NULL,
    `endDate` DATE NOT NULL,
    `startHalfDay` BOOLEAN NOT NULL DEFAULT false,
    `endHalfDay` BOOLEAN NOT NULL DEFAULT false,
    `dayCount` DECIMAL(7, 2) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `decidedById` CHAR(26) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `LeaveApplication_employeeId_status_idx`(`employeeId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `LeaveLedger` (
    `id` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `leaveTypeId` CHAR(26) NOT NULL,
    `entryType` VARCHAR(16) NOT NULL,
    `days` DECIMAL(7, 2) NOT NULL,
    `reason` VARCHAR(255) NOT NULL,
    `leaveApplicationId` CHAR(26) NULL,
    `createdById` CHAR(26) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LeaveLedger_employeeId_leaveTypeId_idx`(`employeeId`, `leaveTypeId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `QualityReview` ADD CONSTRAINT `QualityReview_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QualityReview` ADD CONSTRAINT `QualityReview_reviewerId_fkey` FOREIGN KEY (`reviewerId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QualityReviewScore` ADD CONSTRAINT `QualityReviewScore_reviewId_fkey` FOREIGN KEY (`reviewId`) REFERENCES `QualityReview`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `QualityReviewScore` ADD CONSTRAINT `QualityReviewScore_criterionId_fkey` FOREIGN KEY (`criterionId`) REFERENCES `QualityCriterion`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReworkRecord` ADD CONSTRAINT `ReworkRecord_reviewId_fkey` FOREIGN KEY (`reviewId`) REFERENCES `QualityReview`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReworkRecord` ADD CONSTRAINT `ReworkRecord_taskId_fkey` FOREIGN KEY (`taskId`) REFERENCES `Task`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReworkRecord` ADD CONSTRAINT `ReworkRecord_causeOverriddenById_fkey` FOREIGN KEY (`causeOverriddenById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReworkAttribution` ADD CONSTRAINT `ReworkAttribution_reworkRecordId_fkey` FOREIGN KEY (`reworkRecordId`) REFERENCES `ReworkRecord`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ReworkAttribution` ADD CONSTRAINT `ReworkAttribution_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attendance` ADD CONSTRAINT `Attendance_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Attendance` ADD CONSTRAINT `Attendance_policyId_fkey` FOREIGN KEY (`policyId`) REFERENCES `AttendancePolicy`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeaveApplication` ADD CONSTRAINT `LeaveApplication_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeaveApplication` ADD CONSTRAINT `LeaveApplication_leaveTypeId_fkey` FOREIGN KEY (`leaveTypeId`) REFERENCES `LeaveType`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeaveApplication` ADD CONSTRAINT `LeaveApplication_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeaveLedger` ADD CONSTRAINT `LeaveLedger_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeaveLedger` ADD CONSTRAINT `LeaveLedger_leaveTypeId_fkey` FOREIGN KEY (`leaveTypeId`) REFERENCES `LeaveType`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeaveLedger` ADD CONSTRAINT `LeaveLedger_leaveApplicationId_fkey` FOREIGN KEY (`leaveApplicationId`) REFERENCES `LeaveApplication`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `LeaveLedger` ADD CONSTRAINT `LeaveLedger_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

