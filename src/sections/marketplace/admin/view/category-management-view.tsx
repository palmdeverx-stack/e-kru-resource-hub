'use client';

import type { MarketplaceCategory } from '../../shared/types';

import { useState, useEffect, useCallback } from 'react';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Alert from '@mui/material/Alert';
import Table from '@mui/material/Table';
import Switch from '@mui/material/Switch';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import Tooltip from '@mui/material/Tooltip';
import TableRow from '@mui/material/TableRow';
import Container from '@mui/material/Container';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TextField from '@mui/material/TextField';
import TableHead from '@mui/material/TableHead';
import IconButton from '@mui/material/IconButton';
import Typography from '@mui/material/Typography';
import DialogTitle from '@mui/material/DialogTitle';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import InputAdornment from '@mui/material/InputAdornment';
import TableContainer from '@mui/material/TableContainer';

import { apiFetch as fetch } from 'src/lib/api-fetch';

import { SplashScreen } from 'src/components/loading-screen';
import { TablePaginationCustom } from 'src/components/table/table-pagination-custom';
import { RiAddLine , RiEditLine, RiSearchLine, RiDeleteBinLine, RiPriceTag3Line } from 'src/components/remix-icon';

import { useAuthContext } from 'src/auth/hooks';

import { getCategories } from '../../shared/api';

type CategoryForm = {
  name: string;
  description: string;
  sortOrder: string;
  isActive: boolean;
};

const emptyForm: CategoryForm = {
  name: '',
  description: '',
  sortOrder: '0',
  isActive: true,
};

async function parseMutation(response: Response) {
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'ไม่สามารถดำเนินการได้');
  return result;
}

export function MarketplaceCategoryManagementView() {
  const { user } = useAuthContext();
  const [categories, setCategories] = useState<MarketplaceCategory[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<MarketplaceCategory | null>(null);
  const [deleting, setDeleting] = useState<MarketplaceCategory | null>(null);
  const [form, setForm] = useState<CategoryForm>(emptyForm);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getCategories(true);
      setCategories(result.categories);
      if (result.setupRequired) {
        setError('กรุณารัน Marketplace schema เวอร์ชันล่าสุดใน Supabase');
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'โหลดหมวดหมู่ไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'master_admin') loadCategories();
  }, [loadCategories, user?.role]);

  if (user?.role !== 'master_admin') {
    return (
      <Box sx={{ p: 4 }}>
        <Alert severity="error">เมนูหมวดหมู่สำหรับผู้ดูแล Marketplaceเท่านั้น</Alert>
      </Box>
    );
  }

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...emptyForm,
      sortOrder: String((categories.at(-1)?.sort_order ?? 0) + 10),
    });
    setDialogOpen(true);
  };

  const openEdit = (category: MarketplaceCategory) => {
    setEditing(category);
    setForm({
      name: category.name,
      description: category.description ?? '',
      sortOrder: String(category.sort_order),
      isActive: category.is_active,
    });
    setDialogOpen(true);
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      const response = await fetch(
        editing ? `/api/marketplace/categories/${editing.id}` : '/api/marketplace/categories',
        {
          method: editing ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: form.name,
            description: form.description,
            sortOrder: Number(form.sortOrder),
            isActive: form.isActive,
          }),
        }
      );
      await parseMutation(response);
      setDialogOpen(false);
      await loadCategories();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'บันทึกหมวดหมู่ไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch(`/api/marketplace/categories/${deleting.id}`, {
        method: 'DELETE',
      });
      await parseMutation(response);
      setDeleting(null);
      await loadCategories();
    } catch (deleteError) {
      setDeleting(null);
      setError(deleteError instanceof Error ? deleteError.message : 'ลบหมวดหมู่ไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const searchTerm = search.trim().toLowerCase();
  const filteredItems = categories.filter((category) =>
    [category.name, category.description].join(' ').toLowerCase().includes(searchTerm)
  );
  const activePage = Math.min(page, Math.max(0, Math.ceil(filteredItems.length / rowsPerPage) - 1));
  const paginatedItems = filteredItems.slice(
    activePage * rowsPerPage,
    (activePage + 1) * rowsPerPage
  );

  return (
    <Container maxWidth={false} sx={{ py: { xs: 3 } }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ sm: 'center' }}
        spacing={2}
      >
        <Box>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <RiPriceTag3Line size={30} />
            <Typography component="h1" variant="h3">
              หมวดหมู่
            </Typography>
          </Stack>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            จัดการหมวดหมู่ที่ใช้กับสินค้าใน E-KRU Marketplace
          </Typography>
        </Box>
        <Button variant="contained" startIcon={<RiAddLine />} onClick={openCreate}>
          เพิ่มหมวดหมู่
        </Button>
      </Stack>

      {!!error && (
        <Alert severity="error" sx={{ mt: 3 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <Card variant="outlined" sx={{ p: 2.5, mt: 3, mb: 3, borderRadius: 3 }}>
        <TextField
          fullWidth
          placeholder="ค้นหาชื่อหรือคำอธิบายหมวดหมู่"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(0);
          }}
          slotProps={{
            htmlInput: { 'aria-label': 'ค้นหาชื่อหรือคำอธิบายหมวดหมู่' },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <RiSearchLine />
                </InputAdornment>
              ),
            },
          }}
        />
      </Card>
      <Card variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
        {loading ? (
          <Box sx={{ minHeight: 320, display: 'grid', placeItems: 'center' }}>
            <SplashScreen />
          </Box>
        ) : (
          <TableContainer>
            <Table sx={{ minWidth: 680 }}>
              <TableHead sx={{ '& .MuiTableCell-head': { height: 52 } }}>
                <TableRow>
                  <TableCell />
                  <TableCell>หมวดหมู่</TableCell>
                  <TableCell align="center">ลำดับ</TableCell>
                  <TableCell align="center">สถานะ</TableCell>
                  <TableCell align="right">จัดการ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {paginatedItems.map((category) => (
                  <TableRow key={category.id} hover>
                    <TableCell width={80}>
                      <Box
                        sx={{
                          width: 44,
                          height: 44,
                          display: 'grid',
                          borderRadius: 2,
                          placeItems: 'center',
                          color: 'primary.main',
                          bgcolor: 'primary.lighter',
                        }}
                      >
                        <RiPriceTag3Line size={20} />
                      </Box>
                    </TableCell>
                    <TableCell>
                      <Typography variant="subtitle2">{category.name}</Typography>
                      <Typography variant="body2" color="text.secondary">
                        {category.description || 'ไม่มีคำอธิบาย'}
                      </Typography>
                    </TableCell>
                    <TableCell align="center" width={120}>
                      <Typography variant="body2">ลำดับ {category.sort_order}</Typography>
                    </TableCell>
                    <TableCell align="center" width={130}>
                      <Chip
                        label={category.is_active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                        color={category.is_active ? 'success' : 'default'}
                        size="small"
                        variant="soft"
                      />
                    </TableCell>
                    <TableCell align="right" width={110}>
                      <Tooltip title="แก้ไข">
                        <IconButton onClick={() => openEdit(category)}>
                          <RiEditLine size={19} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="ลบ">
                        <IconButton color="error" onClick={() => setDeleting(category)}>
                          <RiDeleteBinLine size={19} />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {!filteredItems.length && (
                  <TableRow>
                    <TableCell colSpan={5} sx={{ py: 10, textAlign: 'center' }}>
                      <Typography variant="h6">
                        {searchTerm ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีหมวดหมู่'}
                      </Typography>
                      {!searchTerm && (
                        <Typography color="text.secondary">
                          เริ่มต้นด้วยการเพิ่มหมวดหมู่ใหม่
                        </Typography>
                      )}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {!loading && (
          <TablePaginationCustom
            count={filteredItems.length}
            page={activePage}
            rowsPerPage={rowsPerPage}
            rowsPerPageOptions={[10, 20, 50]}
            labelRowsPerPage="แถวต่อหน้า"
            labelDisplayedRows={({ from, to, count }) => `${from}–${to} จาก ${count}`}
            onPageChange={(_, nextPage) => setPage(nextPage)}
            onRowsPerPageChange={(event) => {
              setRowsPerPage(Number(event.target.value));
              setPage(0);
            }}
          />
        )}
      </Card>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{editing ? 'แก้ไขหมวดหมู่' : 'เพิ่มหมวดหมู่'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2.5} sx={{ pt: 1 }}>
            <TextField
              autoFocus
              required
              label="ชื่อหมวดหมู่"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
            />
            <TextField
              multiline
              minRows={3}
              label="คำอธิบาย"
              value={form.description}
              onChange={(event) =>
                setForm((current) => ({ ...current, description: event.target.value }))
              }
            />
            <TextField
              type="number"
              label="ลำดับการแสดง"
              value={form.sortOrder}
              slotProps={{ htmlInput: { min: 0 } }}
              onChange={(event) =>
                setForm((current) => ({ ...current, sortOrder: event.target.value }))
              }
            />
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              <Box>
                <Typography variant="subtitle2">เปิดใช้งาน</Typography>
                <Typography variant="caption" color="text.secondary">
                  แสดงหมวดหมู่นี้ในหน้าร้านและฟอร์มลงสินค้า
                </Typography>
              </Box>
              <Switch
                checked={form.isActive}
                onChange={(_, checked) => setForm((current) => ({ ...current, isActive: checked }))}
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setDialogOpen(false)}>
            ยกเลิก
          </Button>
          <Button
            variant="contained"
            loading={saving}
            disabled={form.name.trim().length < 2}
            onClick={save}
          >
            บันทึก
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(deleting)} onClose={() => setDeleting(null)} maxWidth="xs" fullWidth>
        <DialogTitle>ยืนยันการลบหมวดหมู่</DialogTitle>
        <DialogContent>
          <Typography>
            ต้องการลบหมวดหมู่ “{deleting?.name}” หรือไม่?
            หมวดหมู่ที่มีสินค้าใช้งานอยู่จะไม่สามารถลบได้
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setDeleting(null)}>
            ยกเลิก
          </Button>
          <Button color="error" variant="contained" loading={saving} onClick={remove}>
            ลบหมวดหมู่
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}
