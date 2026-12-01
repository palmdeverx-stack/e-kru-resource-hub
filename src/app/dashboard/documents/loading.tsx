import Stack from '@mui/material/Stack';
import Skeleton from '@mui/material/Skeleton';
import Container from '@mui/material/Container';

export default function Loading() {
  return (
    <Container
      maxWidth={false}
      aria-busy="true"
      aria-label="กำลังโหลดเอกสารของฉัน"
      sx={{ px: { xs: 1.5, sm: 2.5, lg: 4 }, py: { xs: 2, md: 3 } }}
    >
      <Stack spacing={3}>
        <Skeleton variant="rounded" width={220} height={36} />
        <Skeleton variant="rounded" width="100%" height={220} />
      </Stack>
    </Container>
  );
}
