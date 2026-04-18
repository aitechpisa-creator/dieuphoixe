import { useNavigate } from 'react-router-dom';
import { Car, Users, Settings } from 'lucide-react';
import { setCurrentRole, type AppRole } from '@/lib/role';

const Index = () => {
  const navigate = useNavigate();

  const roles = [
    {
      title: 'Giáo Viên',
      desc: 'Đặt xe, xem chuyến & tham gia',
      icon: Users,
      path: '/teacher',
      role: 'teacher' as AppRole,
      gradient: 'from-blue-500 to-blue-600',
      hoverGradient: 'hover:from-blue-600 hover:to-blue-700',
      shadow: 'shadow-blue-500/25',
      iconBg: 'bg-blue-400/20',
    },
    {
      title: 'Điều Phối',
      desc: 'Quản lý chuyến xe & phân xe',
      icon: Car,
      path: '/coordinator',
      role: 'coordinator' as AppRole,
      gradient: 'from-orange-500 to-orange-600',
      hoverGradient: 'hover:from-orange-600 hover:to-orange-700',
      shadow: 'shadow-orange-500/25',
      iconBg: 'bg-orange-400/20',
    },
    {
      title: 'Quản Trị',
      desc: 'Cấu hình giáo viên, xe & tài xế',
      icon: Settings,
      path: '/admin',
      role: 'admin' as AppRole,
      gradient: 'from-purple-500 to-purple-600',
      hoverGradient: 'hover:from-purple-600 hover:to-purple-700',
      shadow: 'shadow-purple-500/25',
      iconBg: 'bg-purple-400/20',
    },
  ];

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50">
      <div className="text-center mb-12">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white mb-4 shadow-lg shadow-blue-500/30">
          <Car className="w-8 h-8" />
        </div>
        <h1 className="text-4xl font-bold text-foreground tracking-tight">Ghép Xe Giáo Viên</h1>
        <p className="text-muted-foreground mt-2 text-lg">Chọn vai trò để tiếp tục</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-4xl w-full">
        {roles.map((role) => (
          <button
            key={role.path}
            onClick={() => {
              setCurrentRole(role.role);
              navigate(role.path);
            }}
            className={`group relative flex flex-col items-center gap-4 p-8 rounded-2xl bg-gradient-to-br ${role.gradient} ${role.hoverGradient} text-white transition-all duration-300 shadow-xl ${role.shadow} hover:shadow-2xl hover:scale-[1.03] active:scale-[0.98]`}
          >
            <div className={`w-16 h-16 rounded-xl ${role.iconBg} flex items-center justify-center transition-transform group-hover:scale-110`}>
              <role.icon className="w-8 h-8" />
            </div>
            <div className="text-center">
              <h2 className="text-xl font-bold">{role.title}</h2>
              <p className="text-sm opacity-80 mt-1">{role.desc}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export default Index;
