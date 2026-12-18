import type { Theme } from '@mui/material/styles';

import { amber, deepOrange } from '@mui/material/colors';

export function getSellerCompletionStyles(theme: Theme, score: number, pending: boolean) {
  const { palette } = theme.vars;
  const scoreTone =
    score <= 20
      ? palette.error
      : score <= 40
        ? { main: deepOrange[500], dark: deepOrange[800], lighter: deepOrange[50] }
        : score <= 60
          ? { main: amber[500], dark: amber[900], lighter: amber[50] }
          : score <= 80
            ? palette.warning
            : palette.info;

  const tone = pending ? palette.warning : scoreTone;

  return {
    badge: {
      px: 1.25,
      py: 0.5,
      flexShrink: 0,
      borderRadius: 1.5,
      bgcolor: tone.lighter,
      color: tone.dark,
      fontVariantNumeric: 'tabular-nums',
    },
    bar: {
      height: 8,
      borderRadius: 8,
      bgcolor: tone.lighter,
      '& .MuiLinearProgress-bar': { borderRadius: 8, bgcolor: tone.main },
    },
  };
}
