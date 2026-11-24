-- Périmètre des attributions de rôle : areas, zones et/ou emplacements exacts.
-- CreateTable
CREATE TABLE "AssignmentArea" (
    "assignmentId" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,

    PRIMARY KEY ("assignmentId", "areaId"),
    CONSTRAINT "AssignmentArea_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "RoleAssignment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AssignmentArea_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "AssignmentLocation" (
    "assignmentId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,

    PRIMARY KEY ("assignmentId", "locationId"),
    CONSTRAINT "AssignmentLocation_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "RoleAssignment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "AssignmentLocation_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "ExactLocation" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

