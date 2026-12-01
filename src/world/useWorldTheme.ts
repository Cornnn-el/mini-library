import { useActiveIsland } from '../islands/store';
import { themeFor, type Theme } from '../themes/themes';

/** Theme and sign text of the open island. Before islands load this is the original German street. */
export function useWorldTheme(): { theme: Theme; buildingName: string } {
  const island = useActiveIsland();
  const theme = themeFor(island?.themeId);
  return { theme, buildingName: island?.buildingName?.trim() || theme.defaultBuildingName };
}
