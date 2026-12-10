-- CreateTable
CREATE TABLE `KRA` (
    `id` CHAR(26) NOT NULL,
    `departmentId` CHAR(26) NOT NULL,
    `designationId` CHAR(26) NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `KRA_departmentId_idx`(`departmentId`),
    INDEX `KRA_designationId_idx`(`designationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `EmployeeKRA` (
    `employeeId` CHAR(26) NOT NULL,
    `kraId` CHAR(26) NOT NULL,
    PRIMARY KEY (`employeeId`, `kraId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `KPIDefinition` (
    `id` CHAR(26) NOT NULL,
    `key` VARCHAR(64) NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `slot` VARCHAR(64) NOT NULL,
    `source` VARCHAR(64) NOT NULL,
    `direction` VARCHAR(16) NOT NULL,
    `normMin` DECIMAL(12, 4) NOT NULL,
    `normMax` DECIMAL(12, 4) NOT NULL,
    `minSample` INTEGER NOT NULL DEFAULT 0,
    `formulaVersion` VARCHAR(16) NOT NULL DEFAULT 'v1',
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `KPIDefinition_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `KPIWeightSet` (
    `id` CHAR(26) NOT NULL,
    `name` VARCHAR(128) NOT NULL,
    `departmentId` CHAR(26) NULL,
    `designationId` CHAR(26) NULL,
    `effectiveFrom` DATE NOT NULL,
    `effectiveTo` DATE NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `KPIWeightSet_departmentId_designationId_effectiveFrom_idx`(`departmentId`, `designationId`, `effectiveFrom`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `KPIWeightItem` (
    `id` CHAR(26) NOT NULL,
    `weightSetId` CHAR(26) NOT NULL,
    `kpiDefinitionId` CHAR(26) NOT NULL,
    `weight` DECIMAL(7, 2) NOT NULL,
    UNIQUE INDEX `KPIWeightItem_weightSetId_kpiDefinitionId_key`(`weightSetId`, `kpiDefinitionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `KPITarget` (
    `id` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `kpiDefinitionId` CHAR(26) NOT NULL,
    `periodMonth` VARCHAR(7) NOT NULL,
    `targetType` VARCHAR(32) NOT NULL,
    `baseValue` DECIMAL(12, 4) NOT NULL,
    `checklistJson` JSON NULL,
    `status` VARCHAR(32) NOT NULL,
    `proposedById` CHAR(26) NULL,
    `approvedById` CHAR(26) NULL,
    `revisionNo` INTEGER NOT NULL DEFAULT 1,
    `revisionReason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `KPITarget_employeeId_periodMonth_idx`(`employeeId`, `periodMonth`),
    INDEX `KPITarget_kpiDefinitionId_periodMonth_idx`(`kpiDefinitionId`, `periodMonth`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ManagerRating` (
    `id` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `periodMonth` VARCHAR(7) NOT NULL,
    `rating` INTEGER NOT NULL,
    `notes` TEXT NULL,
    `ratedById` CHAR(26) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `ManagerRating_employeeId_periodMonth_key`(`employeeId`, `periodMonth`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `KPIEvaluation` (
    `id` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `periodMonth` VARCHAR(7) NOT NULL,
    `version` INTEGER NOT NULL,
    `formulaVersion` VARCHAR(16) NOT NULL,
    `weightSetId` CHAR(26) NOT NULL,
    `finalScore` DECIMAL(7, 2) NOT NULL,
    `grade` VARCHAR(8) NOT NULL,
    `coveragePct` DECIMAL(7, 2) NOT NULL,
    `needsManualReview` BOOLEAN NOT NULL DEFAULT false,
    `inputs` JSON NOT NULL,
    `calculatedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `KPIEvaluation_employeeId_periodMonth_idx`(`employeeId`, `periodMonth`),
    UNIQUE INDEX `KPIEvaluation_employeeId_periodMonth_version_key`(`employeeId`, `periodMonth`, `version`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `KPIScoreComponent` (
    `id` CHAR(26) NOT NULL,
    `evaluationId` CHAR(26) NOT NULL,
    `kpiDefinitionId` CHAR(26) NOT NULL,
    `state` VARCHAR(32) NOT NULL,
    `rawValue` DECIMAL(14, 4) NULL,
    `normalisedScore` DECIMAL(7, 2) NULL,
    `weight` DECIMAL(7, 2) NOT NULL,
    `contribution` DECIMAL(7, 2) NULL,
    `sources` JSON NULL,
    `formulaText` TEXT NULL,
    INDEX `KPIScoreComponent_evaluationId_idx`(`evaluationId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `MonthlyAppraisal` (
    `id` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `periodMonth` VARCHAR(7) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `evaluationId` CHAR(26) NULL,
    `finalScore` DECIMAL(7, 2) NULL,
    `grade` VARCHAR(8) NULL,
    `coveragePct` DECIMAL(7, 2) NULL,
    `approvedById` CHAR(26) NULL,
    `approveJustification` TEXT NULL,
    `publishedAt` DATETIME(3) NULL,
    `acknowledgedAt` DATETIME(3) NULL,
    `employeeComment` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    UNIQUE INDEX `MonthlyAppraisal_employeeId_periodMonth_key`(`employeeId`, `periodMonth`),
    INDEX `MonthlyAppraisal_periodMonth_status_idx`(`periodMonth`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `AppraisalAdjustment` (
    `id` CHAR(26) NOT NULL,
    `appraisalId` CHAR(26) NOT NULL,
    `kpiDefinitionId` CHAR(26) NULL,
    `previousScore` DECIMAL(7, 2) NOT NULL,
    `revisedScore` DECIMAL(7, 2) NOT NULL,
    `reason` TEXT NOT NULL,
    `authorId` CHAR(26) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `AppraisalAdjustment_appraisalId_idx`(`appraisalId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `AppraisalFeedback` (
    `id` CHAR(26) NOT NULL,
    `appraisalId` CHAR(26) NOT NULL,
    `kind` VARCHAR(32) NOT NULL,
    `body` TEXT NOT NULL,
    `visibleToEmployee` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `AppraisalFeedback_appraisalId_idx`(`appraisalId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `PerformanceImprovementPlan` (
    `id` CHAR(26) NOT NULL,
    `employeeId` CHAR(26) NOT NULL,
    `status` VARCHAR(32) NOT NULL,
    `startDate` DATE NOT NULL,
    `endDate` DATE NULL,
    `employeeVisibleSummary` TEXT NULL,
    `outcome` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    INDEX `PerformanceImprovementPlan_employeeId_status_idx`(`employeeId`, `status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ImprovementPlanReview` (
    `id` CHAR(26) NOT NULL,
    `planId` CHAR(26) NOT NULL,
    `reviewDate` DATE NOT NULL,
    `feedback` TEXT NOT NULL,
    `visibleToEmployee` BOOLEAN NOT NULL DEFAULT true,
    `authorId` CHAR(26) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    INDEX `ImprovementPlanReview_planId_idx`(`planId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- ForeignKeys
ALTER TABLE `KRA` ADD CONSTRAINT `KRA_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `KRA` ADD CONSTRAINT `KRA_designationId_fkey` FOREIGN KEY (`designationId`) REFERENCES `Designation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `EmployeeKRA` ADD CONSTRAINT `EmployeeKRA_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `EmployeeKRA` ADD CONSTRAINT `EmployeeKRA_kraId_fkey` FOREIGN KEY (`kraId`) REFERENCES `KRA`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `KPIWeightSet` ADD CONSTRAINT `KPIWeightSet_departmentId_fkey` FOREIGN KEY (`departmentId`) REFERENCES `Department`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `KPIWeightSet` ADD CONSTRAINT `KPIWeightSet_designationId_fkey` FOREIGN KEY (`designationId`) REFERENCES `Designation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `KPIWeightItem` ADD CONSTRAINT `KPIWeightItem_weightSetId_fkey` FOREIGN KEY (`weightSetId`) REFERENCES `KPIWeightSet`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `KPIWeightItem` ADD CONSTRAINT `KPIWeightItem_kpiDefinitionId_fkey` FOREIGN KEY (`kpiDefinitionId`) REFERENCES `KPIDefinition`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `KPITarget` ADD CONSTRAINT `KPITarget_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `KPITarget` ADD CONSTRAINT `KPITarget_kpiDefinitionId_fkey` FOREIGN KEY (`kpiDefinitionId`) REFERENCES `KPIDefinition`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `KPITarget` ADD CONSTRAINT `KPITarget_proposedById_fkey` FOREIGN KEY (`proposedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `KPITarget` ADD CONSTRAINT `KPITarget_approvedById_fkey` FOREIGN KEY (`approvedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `ManagerRating` ADD CONSTRAINT `ManagerRating_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `ManagerRating` ADD CONSTRAINT `ManagerRating_ratedById_fkey` FOREIGN KEY (`ratedById`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `KPIEvaluation` ADD CONSTRAINT `KPIEvaluation_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `KPIEvaluation` ADD CONSTRAINT `KPIEvaluation_weightSetId_fkey` FOREIGN KEY (`weightSetId`) REFERENCES `KPIWeightSet`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `KPIScoreComponent` ADD CONSTRAINT `KPIScoreComponent_evaluationId_fkey` FOREIGN KEY (`evaluationId`) REFERENCES `KPIEvaluation`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `KPIScoreComponent` ADD CONSTRAINT `KPIScoreComponent_kpiDefinitionId_fkey` FOREIGN KEY (`kpiDefinitionId`) REFERENCES `KPIDefinition`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `MonthlyAppraisal` ADD CONSTRAINT `MonthlyAppraisal_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `MonthlyAppraisal` ADD CONSTRAINT `MonthlyAppraisal_evaluationId_fkey` FOREIGN KEY (`evaluationId`) REFERENCES `KPIEvaluation`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `MonthlyAppraisal` ADD CONSTRAINT `MonthlyAppraisal_approvedById_fkey` FOREIGN KEY (`approvedById`) REFERENCES `Employee`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `AppraisalAdjustment` ADD CONSTRAINT `AppraisalAdjustment_appraisalId_fkey` FOREIGN KEY (`appraisalId`) REFERENCES `MonthlyAppraisal`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `AppraisalAdjustment` ADD CONSTRAINT `AppraisalAdjustment_kpiDefinitionId_fkey` FOREIGN KEY (`kpiDefinitionId`) REFERENCES `KPIDefinition`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `AppraisalAdjustment` ADD CONSTRAINT `AppraisalAdjustment_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `AppraisalFeedback` ADD CONSTRAINT `AppraisalFeedback_appraisalId_fkey` FOREIGN KEY (`appraisalId`) REFERENCES `MonthlyAppraisal`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `PerformanceImprovementPlan` ADD CONSTRAINT `PerformanceImprovementPlan_employeeId_fkey` FOREIGN KEY (`employeeId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `ImprovementPlanReview` ADD CONSTRAINT `ImprovementPlanReview_planId_fkey` FOREIGN KEY (`planId`) REFERENCES `PerformanceImprovementPlan`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `ImprovementPlanReview` ADD CONSTRAINT `ImprovementPlanReview_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `Employee`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
