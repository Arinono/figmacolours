interface SwatchData {
  name: string;
  hex: string;
  rgb: { r: number; g: number; b: number };
  swatchNodeName: string;
  theme: 'light' | 'dark';
  schemeNodeName: string;
}

interface VuetifyTheme {
  light: Record<string, string>;
  dark: Record<string, string>;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (component: number) => {
    const hex = Math.round(component * 255).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  };
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function determineThemeFromScheme(schemeNode: SceneNode): 'light' | 'dark' {
  if (schemeNode.name.toLowerCase().includes('light')) {
    return 'light';
  }

  if ('children' in schemeNode) {
    for (const child of schemeNode.children) {
      if (child.name.toLowerCase().includes('light')) {
        return 'light';
      }
      if (child.name.toLowerCase().includes('dark')) {
        return 'dark';
      }
    }
  }

  return 'dark';
}

function extractSwatchData(swatchNode: SceneNode, schemeNode: SceneNode): SwatchData | null {
  let backgroundColor: { r: number; g: number; b: number } | null = null;
  let roleName = 'Unnamed';

  if ('fills' in swatchNode && swatchNode.fills !== figma.mixed && Array.isArray(swatchNode.fills)) {
    const solidFill = swatchNode.fills.find(fill => fill.type === 'SOLID');
    if (solidFill && solidFill.type === 'SOLID' && solidFill.color) {
      backgroundColor = solidFill.color;
    }
  }

  if ('children' in swatchNode) {
    for (const child of swatchNode.children) {
      if (child.name === 'Role') {
        if (child.type === 'TEXT' && 'characters' in child) {
          roleName = child.characters || child.name;
        } else {
          roleName = child.name;
        }
        break;
      }
      if ('children' in child) {
        const roleChild = findRoleInChildren(child);
        if (roleChild) {
          roleName = roleChild;
          break;
        }
      }
    }
  }

  if (backgroundColor) {
    return {
      name: roleName,
      hex: rgbToHex(backgroundColor.r, backgroundColor.g, backgroundColor.b),
      rgb: backgroundColor,
      swatchNodeName: swatchNode.name,
      theme: determineThemeFromScheme(schemeNode),
      schemeNodeName: schemeNode.name
    };
  }

  return null;
}

function findRoleInChildren(node: SceneNode): string | null {
  if ('children' in node) {
    for (const child of node.children) {
      if (child.name === 'Role') {
        if (child.type === 'TEXT' && 'characters' in child) {
          return child.characters || child.name;
        }
        return child.name;
      }
      if ('children' in child) {
        const found = findRoleInChildren(child);
        if (found) return found;
      }
    }
  }
  return null;
}

function findSwatchesInScheme(schemeNode: SceneNode, swatches: SwatchData[] = []): SwatchData[] {
  function findSwatchesRecursive(node: SceneNode): void {
    if (node.name === 'Swatch' || node.name.includes('Swatch')) {
      const swatchData = extractSwatchData(node, schemeNode);
      if (swatchData) {
        swatches.push(swatchData);
      }
    }

    if ('children' in node) {
      node.children.forEach(child => {
        findSwatchesRecursive(child);
      });
    }
  }

  findSwatchesRecursive(schemeNode);
  return swatches;
}

function findSchematicGroups(node: SceneNode, schemes: SceneNode[] = []): SceneNode[] {
  if (node.name.toLowerCase().includes('schematic') && node.name.toLowerCase().includes('group')) {
    if ('children' in node) {
      node.children.forEach(child => {
        if (child.name.toLowerCase().includes('scheme')) {
          schemes.push(child);
        }
      });
    }
  }

  if ('children' in node) {
    node.children.forEach(child => {
      findSchematicGroups(child, schemes);
    });
  }

  return schemes;
}

function createVuetifyTheme(swatches: SwatchData[]): VuetifyTheme {
  const vuetifyTheme: VuetifyTheme = {
    light: {},
    dark: {}
  };

  swatches.forEach(swatch => {
    const colorName = swatch.name.toLowerCase().replace(/\s+/g, '-');
    vuetifyTheme[swatch.theme][colorName] = swatch.hex;
  });

  return vuetifyTheme;
}

function scanPageForSwatches(): void {
  const allSwatches: SwatchData[] = [];
  const schemes: SceneNode[] = [];

  figma.currentPage.children.forEach(node => {
    findSchematicGroups(node, schemes);
  });

  schemes.forEach(scheme => {
    findSwatchesInScheme(scheme, allSwatches);
  });

  const lightSwatches = allSwatches.filter(s => s.theme === 'light');
  const darkSwatches = allSwatches.filter(s => s.theme === 'dark');

  const uniqueLightSwatches = lightSwatches.filter((swatch, index, self) =>
    index === self.findIndex(s => s.name === swatch.name)
  );

  const uniqueDarkSwatches = darkSwatches.filter((swatch, index, self) =>
    index === self.findIndex(s => s.name === swatch.name)
  );

  const allUniqueSwatches = [...uniqueLightSwatches, ...uniqueDarkSwatches];
  const colors = createVuetifyTheme(allUniqueSwatches);

  const result = {
    totalSwatches: allSwatches.length,
    lightSwatches: uniqueLightSwatches.length,
    darkSwatches: uniqueDarkSwatches.length,
    pageName: figma.currentPage.name,
    schemes: schemes.map(s => ({ name: s.name, theme: determineThemeFromScheme(s) })),
    rawSwatches: allUniqueSwatches
  };

  const jsonOutput = JSON.stringify(result, null, 2);
  console.log('Vuetify Theme Data:', jsonOutput);
  console.log({ colors });

  figma.notify(`Found ${uniqueLightSwatches.length} light + ${uniqueDarkSwatches.length} dark theme swatches`);
}

scanPageForSwatches();

figma.closePlugin();
