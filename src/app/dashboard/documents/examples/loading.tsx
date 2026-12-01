import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Skeleton from '@mui/material/Skeleton';
import Container from '@mui/material/Container';

export default function Loading() {
  return (
    <Container maxWidth="xl" sx={{ py: 3 }} aria-busy="true" aria-label="กำลังโหลดเอกสารตัวอย่าง">
      <Stack spacing={3}>
        <Skeleton variant="rounded" width={220} height={36} />
        <Skeleton variant="rounded" height={56} />
        <Box
          sx={{
            display: 'grid',
            gap: 2,
            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
          }}
        >
          {['first', 'second', 'third', 'fourth'].map((item) => (
            <Skeleton key={item} variant="rounded" height={250} />
          ))}
        </Box>
      </Stack>
    </Container>
  );
}
