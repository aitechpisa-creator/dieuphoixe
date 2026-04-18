import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp, type AppState } from '@/contexts/AppContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Settings, Plus, Trash2, Save, Users, Car, MapPin, AlertTriangle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { setCurrentRole } from '@/lib/role';
import type { Teacher, Driver, Vehicle, Route } from '@/data/initialData';
import { isSupabaseConfigured } from '@/integrations/supabase/client';
import { PisaProductCredit } from '@/components/PisaProductCredit';

/** Gọi sau khi đã cập nhật state cục bộ — đẩy lên máy chủ + toast (một chỗ). */
async function saveWithRemotePush(
  pushRemoteSnapshot: (patch?: Partial<AppState>) => Promise<void>,
  patch: Partial<AppState>,
  successTitle: string,
): Promise<void> {
  try {
    await pushRemoteSnapshot(patch);
    toast({
      title: successTitle,
      description: isSupabaseConfigured ? 'Đã lưu lên máy chủ.' : undefined,
    });
  } catch (e) {
    console.error(e);
    toast({
      title: isSupabaseConfigured ? 'Không lưu được lên máy chủ' : 'Chưa cấu hình máy chủ',
      description: isSupabaseConfigured
        ? 'Kiểm tra mạng rồi thử lại.'
        : 'Thêm VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY khi build (Netlify).',
      variant: 'destructive',
    });
  }
}

const AdminView = () => {
  const navigate = useNavigate();
  const { teachers, drivers, vehicles, routes, mergeDecisions, setTeachers, setDrivers, setVehicles, setRoutes } = useApp();

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-purple-50 via-white to-violet-50">
      <PisaProductCredit variant="admin" placement="top" />
      <header className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setCurrentRole('coordinator');
              navigate('/coordinator');
            }}
            title="Về điều phối"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-purple-500 flex items-center justify-center">
              <Settings className="w-4 h-4 text-white" />
            </div>
            <h1 className="text-xl font-bold text-purple-700">Quản Trị</h1>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto w-full p-6">
        <Tabs defaultValue="teachers">
          <TabsList className="mb-6 bg-purple-100">
            <TabsTrigger value="teachers" className="data-[state=active]:bg-purple-500 data-[state=active]:text-white">
              <Users className="w-4 h-4 mr-1" /> Giáo Viên
            </TabsTrigger>
            <TabsTrigger value="drivers" className="data-[state=active]:bg-purple-500 data-[state=active]:text-white">
              <Car className="w-4 h-4 mr-1" /> Tài Xế & Xe
            </TabsTrigger>
            <TabsTrigger value="routes" className="data-[state=active]:bg-purple-500 data-[state=active]:text-white">
              <MapPin className="w-4 h-4 mr-1" /> Tuyến Đường
            </TabsTrigger>
            <TabsTrigger value="merge-decisions" className="data-[state=active]:bg-purple-500 data-[state=active]:text-white">
              <AlertTriangle className="w-4 h-4 mr-1" /> Từ chối ghép
            </TabsTrigger>
          </TabsList>

          <TabsContent value="teachers">
            <TeacherAdmin teachers={teachers} setTeachers={setTeachers} />
          </TabsContent>
          <TabsContent value="drivers">
            <DriverVehicleAdmin drivers={drivers} vehicles={vehicles} setDrivers={setDrivers} setVehicles={setVehicles} />
          </TabsContent>
          <TabsContent value="routes">
            <RouteAdmin routes={routes} setRoutes={setRoutes} />
          </TabsContent>
          <TabsContent value="merge-decisions">
            <MergeDecisionAdmin mergeDecisions={mergeDecisions} teachers={teachers} routes={routes} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
};

function TeacherAdmin({ teachers, setTeachers }: { teachers: Teacher[]; setTeachers: (t: Teacher[]) => void }) {
  const { pushRemoteSnapshot } = useApp();
  const [editData, setEditData] = useState<Teacher[]>(teachers);

  /** Khớp form với dữ liệu máy chủ sau bootstrap / realtime. */
  useEffect(() => {
    setEditData(teachers);
  }, [teachers]);

  const addRow = () => {
    setEditData([...editData, { id: crypto.randomUUID(), name: '', phone: '' }]);
  };
  const removeRow = (id: string) => setEditData(editData.filter(t => t.id !== id));
  const updateRow = (id: string, field: keyof Teacher, value: string) => {
    setEditData(editData.map(t => t.id === id ? { ...t, [field]: value } : t));
  };
  const save = async () => {
    const next = editData.filter(t => t.name.trim());
    setTeachers(next);
    await saveWithRemotePush(pushRemoteSnapshot, { teachers: next }, 'Đã lưu danh sách giáo viên!');
  };

  return (
    <Card className="border-purple-100">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-purple-700">Danh Sách Giáo Viên</CardTitle>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={addRow}><Plus className="w-4 h-4 mr-1" /> Thêm</Button>
          <Button size="sm" onClick={save} className="bg-purple-500 hover:bg-purple-600"><Save className="w-4 h-4 mr-1" /> Lưu</Button>
        </div>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow><TableHead>Tên</TableHead><TableHead>Số Điện Thoại</TableHead><TableHead className="w-12"></TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {editData.map(t => (
              <TableRow key={t.id}>
                <TableCell><Input value={t.name} onChange={e => updateRow(t.id, 'name', e.target.value)} placeholder="Tên GV" /></TableCell>
                <TableCell><Input value={t.phone} onChange={e => updateRow(t.id, 'phone', e.target.value)} placeholder="SĐT" /></TableCell>
                <TableCell><Button size="icon" variant="ghost" onClick={() => removeRow(t.id)}><Trash2 className="w-4 h-4 text-red-400" /></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function DriverVehicleAdmin({ drivers, vehicles, setDrivers, setVehicles }: {
  drivers: Driver[]; vehicles: Vehicle[]; setDrivers: (d: Driver[]) => void; setVehicles: (v: Vehicle[]) => void;
}) {
  const { pushRemoteSnapshot } = useApp();
  const [editDrivers, setEditDrivers] = useState<Driver[]>(drivers);
  const [editVehicles, setEditVehicles] = useState<Vehicle[]>(vehicles);

  useEffect(() => {
    setEditDrivers(drivers);
    setEditVehicles(vehicles);
  }, [drivers, vehicles]);

  const addDriver = () => {
    const newId = crypto.randomUUID();
    setEditDrivers([...editDrivers, { id: newId, name: '', phone: '' }]);
    setEditVehicles([...editVehicles, { id: crypto.randomUUID(), name: '', seats: 6, driverId: newId }]);
  };
  const removeDriver = (id: string) => {
    setEditDrivers(editDrivers.filter(d => d.id !== id));
    setEditVehicles(editVehicles.filter(v => v.driverId !== id));
  };
  const save = async () => {
    const nextD = editDrivers.filter(d => d.name.trim());
    const nextV = editVehicles.filter(v => v.name.trim());
    setDrivers(nextD);
    setVehicles(nextV);
    await saveWithRemotePush(pushRemoteSnapshot, { drivers: nextD, vehicles: nextV }, 'Đã lưu danh sách tài xế & xe!');
  };

  return (
    <Card className="border-purple-100">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-purple-700">Tài Xế & Xe</CardTitle>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={addDriver}><Plus className="w-4 h-4 mr-1" /> Thêm</Button>
          <Button size="sm" onClick={save} className="bg-purple-500 hover:bg-purple-600"><Save className="w-4 h-4 mr-1" /> Lưu</Button>
        </div>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tài Xế</TableHead><TableHead>SĐT</TableHead>
              <TableHead>Tên Xe</TableHead><TableHead>Số Chỗ</TableHead>
              <TableHead className="w-12"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {editDrivers.map(d => {
              const v = editVehicles.find(ve => ve.driverId === d.id);
              return (
                <TableRow key={d.id}>
                  <TableCell><Input value={d.name} onChange={e => setEditDrivers(editDrivers.map(dr => dr.id === d.id ? { ...dr, name: e.target.value } : dr))} placeholder="Tên tài xế" /></TableCell>
                  <TableCell><Input value={d.phone} onChange={e => setEditDrivers(editDrivers.map(dr => dr.id === d.id ? { ...dr, phone: e.target.value } : dr))} placeholder="SĐT" /></TableCell>
                  <TableCell><Input value={v?.name ?? ''} onChange={e => setEditVehicles(editVehicles.map(ve => ve.driverId === d.id ? { ...ve, name: e.target.value } : ve))} placeholder="Tên xe" /></TableCell>
                  <TableCell><Input type="number" value={v?.seats ?? 6} onChange={e => setEditVehicles(editVehicles.map(ve => ve.driverId === d.id ? { ...ve, seats: Number(e.target.value) } : ve))} className="w-20" /></TableCell>
                  <TableCell><Button size="icon" variant="ghost" onClick={() => removeDriver(d.id)}><Trash2 className="w-4 h-4 text-red-400" /></Button></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function RouteAdmin({ routes, setRoutes }: { routes: Route[]; setRoutes: (r: Route[]) => void }) {
  const { pushRemoteSnapshot } = useApp();
  const [editData, setEditData] = useState<Route[]>(routes);

  useEffect(() => {
    setEditData(routes);
  }, [routes]);

  const addRow = () => setEditData([...editData, { id: crypto.randomUUID(), name: '' }]);
  const removeRow = (id: string) => setEditData(editData.filter(r => r.id !== id));
  const save = async () => {
    const next = editData.filter(r => r.name.trim());
    setRoutes(next);
    await saveWithRemotePush(pushRemoteSnapshot, { routes: next }, 'Đã lưu danh sách tuyến đường!');
  };

  return (
    <Card className="border-purple-100">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-purple-700">Tuyến Đường</CardTitle>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={addRow}><Plus className="w-4 h-4 mr-1" /> Thêm</Button>
          <Button size="sm" onClick={save} className="bg-purple-500 hover:bg-purple-600"><Save className="w-4 h-4 mr-1" /> Lưu</Button>
        </div>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow><TableHead>Tên Tuyến Đường</TableHead><TableHead className="w-12"></TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {editData.map(r => (
              <TableRow key={r.id}>
                <TableCell><Input value={r.name} onChange={e => setEditData(editData.map(ro => ro.id === r.id ? { ...ro, name: e.target.value } : ro))} placeholder="VD: Hạ Long → Cẩm Phả" /></TableCell>
                <TableCell><Button size="icon" variant="ghost" onClick={() => removeRow(r.id)}><Trash2 className="w-4 h-4 text-red-400" /></Button></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function MergeDecisionAdmin({
  mergeDecisions,
  teachers,
  routes,
}: {
  mergeDecisions: Array<{
    id: string;
    teacherId: string;
    routeId: string;
    requestedTimeSlot: string;
    candidateTimeSlot: string;
    decision: 'accepted' | 'declined';
    createdAt: string;
  }>;
  teachers: Teacher[];
  routes: Route[];
}) {
  const teacherName = (id: string) => teachers.find((teacher) => teacher.id === id)?.name ?? 'N/A';
  const routeName = (id: string) => routes.find((route) => route.id === id)?.name ?? 'N/A';
  const declined = mergeDecisions.filter((item) => item.decision === 'declined');

  return (
    <Card className="border-purple-100">
      <CardHeader>
        <CardTitle className="text-purple-700">Lịch sử giáo viên từ chối ghép chuyến</CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Giáo viên</TableHead>
              <TableHead>Tuyến</TableHead>
              <TableHead>Giờ yêu cầu</TableHead>
              <TableHead>Giờ chuyến đề xuất</TableHead>
              <TableHead>Thời điểm</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {declined.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground">
                  Chưa có dữ liệu từ chối ghép chuyến.
                </TableCell>
              </TableRow>
            ) : (
              declined.map((item) => (
                <TableRow key={item.id}>
                  <TableCell>{teacherName(item.teacherId)}</TableCell>
                  <TableCell>{routeName(item.routeId)}</TableCell>
                  <TableCell>{item.requestedTimeSlot}</TableCell>
                  <TableCell>{item.candidateTimeSlot}</TableCell>
                  <TableCell>{new Date(item.createdAt).toLocaleString('vi-VN')}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export default AdminView;
