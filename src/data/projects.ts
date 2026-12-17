export const projectDisciplines = [
  { id: "dien-tu-vien-thong", label: "Điện tử viễn thông", icon: "cpu" },
  {
    id: "dieu-khien-tu-dong-hoa",
    label: "Điều khiển và tự động hoá",
    icon: "robot",
  },
] as const;

const projectTypes = [
  { id: "nhung", label: "Đồ án nhúng" },
  { id: "chuyen-nganh", label: "Đồ án chuyên ngành" },
  { id: "tot-nghiep-tong-hop", label: "Đồ án tốt nghiệp/tổng hợp" },
] as const;

export const projectCategoryGroups = projectDisciplines.map((discipline) => ({
  ...discipline,
  types: projectTypes.map((type) => ({
    ...type,
    id: `${discipline.id}-${type.id}`,
  })),
}));

export const projectCategoryLabels: Readonly<Record<string, string>> =
  Object.fromEntries(
    projectCategoryGroups.flatMap((group) =>
      group.types.map((type) => [type.id, `${group.label} · ${type.label}`]),
    ),
  );
