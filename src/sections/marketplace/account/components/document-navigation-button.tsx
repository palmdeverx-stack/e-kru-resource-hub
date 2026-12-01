'use client';

import type { ButtonProps } from '@mui/material/Button';

import Button from '@mui/material/Button';

import { RouterLink } from 'src/routes/components';

type Props = Pick<ButtonProps, 'children' | 'color' | 'size' | 'variant' | 'aria-current'> & {
  href: string;
};

export function DocumentNavigationButton(props: Props) {
  return <Button component={RouterLink} {...props} />;
}
