import { prisma } from "@/lib/prisma";
import { newId } from "@/lib/id";
import type { AuthUser } from "@/lib/permissions/can";
import { forbidden } from "@/lib/errors";

export type TasksViewConfig = {
  mine?: boolean;
  projectId?: string;
  status?: string;
  view?: "table" | "board";
};

export async function listTaskSavedViews(user: AuthUser) {
  if (!user.id) throw forbidden();
  return prisma.savedView.findMany({
    where: { userId: user.id, module: "tasks" },
    orderBy: { name: "asc" },
  });
}

export async function saveTaskView(
  user: AuthUser,
  name: string,
  config: TasksViewConfig,
) {
  const id = newId();
  return prisma.savedView.upsert({
    where: {
      userId_module_name: { userId: user.id, module: "tasks", name: name.trim() },
    },
    create: {
      id,
      userId: user.id,
      module: "tasks",
      name: name.trim(),
      config,
    },
    update: { config },
  });
}
