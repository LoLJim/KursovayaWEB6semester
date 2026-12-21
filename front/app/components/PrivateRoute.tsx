// 'use client';
// import { useEffect, useState } from 'react';
// import { useRouter } from 'next/navigation';
//
//
// export default function PrivateRoute({ children, allowedRoles }: { children: React.ReactNode; allowedRoles: string[] }) {
//   const [authorized, setAuthorized] = useState(false);
//   const router = useRouter();
//
//   useEffect(() => {
//     const token = localStorage.getItem('token');
//     //const role = getRole();
//     if (!token) {
//       router.push('/login');
//     } else if (role && !allowedRoles.includes(role)) {
//       router.push(`/${role}`);
//     } else {
//       setAuthorized(true);
//     }
//   }, []);
//
//   if (!authorized) {
//     return (
//       <div className="flex items-center justify-center min-h-[60vh]">
//         <div className="w-12 h-12 border-4 border-green-500 border-t-transparent rounded-full animate-spin"></div>
//       </div>
//     );
//   }
//
//   return <>{children}</>;
// }
