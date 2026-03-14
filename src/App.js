import React, { useState, useEffect } from "react";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInAnonymously,
  signInWithCustomToken,
  onAuthStateChanged,
} from "firebase/auth";
import {
  getFirestore,
  collection,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  updateDoc,
} from "firebase/firestore";
import {
  CheckCircle2,
  Circle,
  BrainCircuit,
  Activity,
  BookOpen,
  Heart,
  Moon,
  Sun,
  Leaf,
  Coffee,
  Home,
  ListTodo,
  BarChart2,
  History,
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Repeat,
  Trash2,
  GripVertical,
  Ban,
} from "lucide-react";

// --- Firebase Initialization ---
// --- Firebase Initialization ---
const firebaseConfig = {
  apiKey: "AIzaSyA7xGau_BwlYFBD29_ErfyCIige6dIk6YU",
  authDomain: "nusq-70781.firebaseapp.com",
  projectId: "nusq-70781",
  storageBucket: "nusq-70781.firebasestorage.app",
  messagingSenderId: "605528994239",
  appId: "1:605528994239:web:0b40441a616c8993ad310a",
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = "nusq-70781"; // هذا اسم مشروعك

export default function NusqApp() {
  // --- Auth & DB States ---
  const [user, setUser] = useState(null);
  const [tasks, setTasks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // --- UI States ---
  const [theme, setTheme] = useState("executive");
  const [activeTab, setActiveTab] = useState("home");
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [analyticsPeriod, setAnalyticsPeriod] = useState("أسبوعي");

  // Drag and Drop State
  const [draggedTaskId, setDraggedTaskId] = useState(null);

  // New Task Form State
  const [newTask, setNewTask] = useState({
    title: "",
    category: "دراسي",
    isRecurring: false,
    recurringType: "interval",
    intervalValue: 1,
    intervalUnit: "يوم",
    selectedDays: [],
    repeatEndType: "never",
    repeatCount: 10,
    repeatEndDate: "",
  });

  const weekDays = [
    "الأحد",
    "الإثنين",
    "الثلاثاء",
    "الأربعاء",
    "الخميس",
    "الجمعة",
    "السبت",
  ];

  // --- Configuration ---
  const themes = {
    executive: {
      bg: "bg-[#FDFBF7]",
      text: "text-[#1A2E44]",
      card: "bg-white",
      accent: "bg-[#1A2E44]",
      accentText: "text-[#FDFBF7]",
      border: "border-[#E5E0D8]",
      highlight: "text-[#D4AF37]",
      navBg: "bg-white/90 backdrop-blur-md",
    },
    nature: {
      bg: "bg-[#F4F7F4]",
      text: "text-[#2C4C3B]",
      card: "bg-white",
      accent: "bg-[#5B8C6A]",
      accentText: "text-white",
      border: "border-[#DCE5DE]",
      highlight: "text-[#D4AF37]",
      navBg: "bg-[#F4F7F4]/90 backdrop-blur-md",
    },
    deep: {
      bg: "bg-[#0F1115]",
      text: "text-[#E2E8F0]",
      card: "bg-[#1E2128]",
      accent: "bg-[#D4AF37]",
      accentText: "text-[#0F1115]",
      border: "border-[#2D3340]",
      highlight: "text-[#D4AF37]",
      navBg: "bg-[#0F1115]/90 backdrop-blur-md",
    },
  };

  const categories = [
    { id: "دراسي", icon: BookOpen, color: "text-blue-500", bg: "bg-blue-500" },
    { id: "جسدي", icon: Activity, color: "text-green-500", bg: "bg-green-500" },
    { id: "روحي", icon: Heart, color: "text-purple-500", bg: "bg-purple-500" },
    { id: "شخصي", icon: Sun, color: "text-yellow-500", bg: "bg-yellow-500" },
  ];

  const currentTheme = themes[theme];

  // Derived Data for today
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  // Hide templates from daily view if they are purely templates
  const todayTasks = tasks.filter(
    (t) =>
      (t.createdAt >= todayStart.getTime() || !t.completed) &&
      t.status !== "stopped"
  );

  const completedTasksCount = todayTasks.filter((t) => t.completed).length;
  const totalTasksCount = todayTasks.length;
  const todayProgressPercent =
    totalTasksCount === 0
      ? 0
      : Math.round((completedTasksCount / totalTasksCount) * 100);

  // --- Firebase Effects ---

  useEffect(() => {
    const initAuth = async () => {
      try {
        if (
          typeof __initial_auth_token !== "undefined" &&
          __initial_auth_token
        ) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (error) {
        console.error("Auth initialization failed:", error);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    setIsLoading(true);
    const tasksRef = collection(
      db,
      "artifacts",
      appId,
      "users",
      user.uid,
      "tasks"
    );

    const unsubscribe = onSnapshot(tasksRef, (snapshot) => {
      const fetchedTasks = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      fetchedTasks.sort((a, b) => b.createdAt - a.createdAt);
      setTasks(fetchedTasks);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, [user]);

  // --- NEW: المولد التلقائي للمهام المتكررة (Auto Generator) ---
  useEffect(() => {
    if (!user || tasks.length === 0) return;

    const generateDailyTasks = async () => {
      // 1. نجيب كل المهام المتكررة النشطة (القوالب)
      const templates = tasks.filter(
        (t) => t.isRecurring && t.status === "active"
      );

      templates.forEach(async (template) => {
        // إذا قالب المهمة اتسوى اليوم، ما نحتاج ننسخه اليوم
        if (template.createdAt >= todayStart.getTime()) return;

        // نشيك هل التطبيق سبق وسوى نسخة لهذي المهمة اليوم؟
        const hasInstanceToday = tasks.some(
          (t) =>
            t.templateId === template.id && t.createdAt >= todayStart.getTime()
        );

        if (!hasInstanceToday) {
          let shouldGenerate = false;
          const details = template.recurringDetails;

          // فحص الحدود (متى توقف؟)
          if (details.endType === "date" && details.endDate) {
            const end = new Date(details.endDate).getTime();
            if (todayStart.getTime() > end) {
              await updateDoc(
                doc(
                  db,
                  "artifacts",
                  appId,
                  "users",
                  user.uid,
                  "tasks",
                  template.id
                ),
                { status: "stopped" }
              );
              return;
            }
          }
          if (details.endType === "count") {
            const pastInstancesCount =
              tasks.filter((t) => t.templateId === template.id).length + 1;
            if (pastInstancesCount >= details.count) {
              await updateDoc(
                doc(
                  db,
                  "artifacts",
                  appId,
                  "users",
                  user.uid,
                  "tasks",
                  template.id
                ),
                { status: "stopped" }
              );
              return;
            }
          }

          // فحص الأيام والفترات عشان نعرف لو اليوم هو وقتها!
          if (details.type === "days") {
            const todayName = weekDays[todayStart.getDay()];
            if (details.selectedDays.includes(todayName)) shouldGenerate = true;
          } else if (details.type === "interval") {
            const diffTime = Math.abs(
              todayStart.getTime() -
                new Date(template.createdAt).setHours(0, 0, 0, 0)
            );
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            if (
              details.intervalUnit === "يوم" &&
              diffDays % details.intervalValue === 0
            ) {
              shouldGenerate = true;
            }
          }

          // إذا جا وقتها، نولدها فوراً!
          if (shouldGenerate) {
            const newInstance = {
              title: template.title,
              category: template.category,
              completed: false,
              createdAt: Date.now(),
              status: "active",
              isRecurring: false, // النسخة الجديدة ما تتكرر من نفسها
              templateId: template.id, // نربطها بالقالب الأساسي عشان السجل
            };
            await setDoc(
              doc(
                db,
                "artifacts",
                appId,
                "users",
                user.uid,
                "tasks",
                Date.now().toString()
              ),
              newInstance
            );
          }
        }
      });
    };

    generateDailyTasks();
  }, [tasks, user]); // يشتغل لما تتحدث المهام عشان يشيك

  // --- Database CRUD Functions ---

  const getCategoryIcon = (catId) =>
    categories.find((c) => c.id === catId)?.icon || Circle;

  const toggleDaySelection = (day) => {
    setNewTask((prev) => ({
      ...prev,
      selectedDays: prev.selectedDays.includes(day)
        ? prev.selectedDays.filter((d) => d !== day)
        : [...prev.selectedDays, day],
    }));
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!newTask.title.trim() || !user) return;

    const taskId = Date.now().toString();
    const taskData = {
      title: newTask.title,
      category: newTask.category,
      completed: false,
      createdAt: Date.now(),
      status: "active",
      isRecurring: newTask.isRecurring,
      recurringDetails: newTask.isRecurring
        ? {
            type: newTask.recurringType,
            intervalValue: newTask.intervalValue,
            intervalUnit: newTask.intervalUnit,
            selectedDays: newTask.selectedDays,
            endType: newTask.repeatEndType,
            count: newTask.repeatCount,
            endDate: newTask.repeatEndDate,
          }
        : null,
    };

    try {
      await setDoc(
        doc(db, "artifacts", appId, "users", user.uid, "tasks", taskId),
        taskData
      );
      setNewTask({
        title: "",
        category: "دراسي",
        isRecurring: false,
        recurringType: "interval",
        intervalValue: 1,
        intervalUnit: "يوم",
        selectedDays: [],
        repeatEndType: "never",
        repeatCount: 10,
        repeatEndDate: "",
      });
      setIsAddModalOpen(false);
    } catch (err) {
      console.error("Error adding task: ", err);
    }
  };

  const toggleTask = async (id, currentStatus) => {
    if (!user) return;
    try {
      await updateDoc(
        doc(db, "artifacts", appId, "users", user.uid, "tasks", id),
        { completed: !currentStatus }
      );
    } catch (err) {
      console.error("Error updating task: ", err);
    }
  };

  const deleteTask = async (id) => {
    if (!user) return;
    try {
      await deleteDoc(
        doc(db, "artifacts", appId, "users", user.uid, "tasks", id)
      );
    } catch (err) {
      console.error("Error deleting task: ", err);
    }
  };

  const stopRecurringTask = async (id) => {
    if (!user) return;
    try {
      // نوقف القالب بس! التاريخ القديم بيبقى محفوظ!
      await updateDoc(
        doc(db, "artifacts", appId, "users", user.uid, "tasks", id),
        { status: "stopped" }
      );
      alert("تم إيقاف التكرار! تعبك السابق محفوظ وماراح تنزل لك بكرة.");
    } catch (err) {
      console.error("Error stopping task: ", err);
    }
  };

  const handleDragStart = (e, id) => {
    setDraggedTaskId(id);
    e.dataTransfer.effectAllowed = "move";
    setTimeout(() => {
      e.target.style.opacity = "0.5";
    }, 0);
  };
  const handleDragOver = (e, targetId) => {
    e.preventDefault();
    if (!draggedTaskId || draggedTaskId === targetId) return;
    setTasks((prevTasks) => {
      const draggedIndex = prevTasks.findIndex((t) => t.id === draggedTaskId);
      const targetIndex = prevTasks.findIndex((t) => t.id === targetId);
      const newTasks = [...prevTasks];
      const [draggedItem] = newTasks.splice(draggedIndex, 1);
      newTasks.splice(targetIndex, 0, draggedItem);
      return newTasks;
    });
  };
  const handleDragEnd = (e) => {
    e.target.style.opacity = "1";
    setDraggedTaskId(null);
  };

  const calculateHistory = () => {
    const daysMap = {};
    tasks.forEach((task) => {
      // نستثني القوالب اللي ما انحلت من الحسابات عشان ما تخرب النسبة
      if (task.isRecurring && !task.completed) return;

      const dateStr = new Intl.DateTimeFormat("ar-OM", {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(new Date(task.createdAt));
      if (!daysMap[dateStr])
        daysMap[dateStr] = { dateStr, completed: 0, total: 0 };
      daysMap[dateStr].total += 1;
      if (task.completed) daysMap[dateStr].completed += 1;
    });

    return Object.values(daysMap)
      .map((day) => ({
        ...day,
        percentage: Math.round((day.completed / day.total) * 100),
      }))
      .sort((a, b) => new Date(b.dateStr) - new Date(a.dateStr));
  };
  const historyData = calculateHistory();

  // --- Sub-Components ---
  const TaskItem = ({ task }) => {
    const Icon = getCategoryIcon(task.category);
    // نخفي المهام الموقوفة
    if (task.status === "stopped") return null;

    // إذا كانت مهمة متكررة ونسخة لليوم، نعتبرها عادية بس نعطيها أيقونة متكررة
    const isActuallyRecurring = task.isRecurring || task.templateId;

    return (
      <div
        draggable
        onDragStart={(e) => handleDragStart(e, task.id)}
        onDragOver={(e) => handleDragOver(e, task.id)}
        onDragEnd={handleDragEnd}
        className={`flex items-center p-3 rounded-xl transition-all duration-300 border ${
          currentTheme.border
        } ${
          task.completed
            ? "opacity-60 bg-opacity-50"
            : `${currentTheme.card} hover:shadow-md`
        } ${
          draggedTaskId === task.id
            ? "shadow-lg ring-2 ring-blue-500 ring-opacity-50"
            : ""
        } group`}
      >
        <div className="cursor-grab active:cursor-grabbing ml-3 text-gray-400 hover:text-gray-600 transition-colors">
          <GripVertical size={18} />
        </div>
        <div
          onClick={() => toggleTask(task.id, task.completed)}
          className="ml-3 cursor-pointer transition-all duration-300"
        >
          {task.completed ? (
            <CheckCircle2 size={24} className="text-green-500" />
          ) : (
            <Circle size={24} className="opacity-30 hover:opacity-80" />
          )}
        </div>

        <div
          onClick={() => toggleTask(task.id, task.completed)}
          className={`flex-1 cursor-pointer transition-all duration-300 ${
            task.completed ? "line-through opacity-70" : ""
          }`}
        >
          <h4 className="font-medium text-sm">{task.title}</h4>
          <span className="text-[10px] opacity-60 flex items-center gap-1 mt-1">
            <Icon size={10} /> {task.category}
            {isActuallyRecurring && (
              <span className="mr-2 text-blue-500 font-bold flex items-center gap-1">
                <Repeat size={8} /> متكررة
              </span>
            )}
          </span>
        </div>

        {isActuallyRecurring && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              stopRecurringTask(task.templateId || task.id);
            }}
            className="p-2 text-orange-400 opacity-0 group-hover:opacity-100 hover:text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-900/20 rounded-lg transition-all"
            title="إيقاف التكرار (أرشفة)"
          >
            <Ban size={16} />
          </button>
        )}

        <button
          onClick={(e) => {
            e.stopPropagation();
            deleteTask(task.id);
          }}
          className="p-2 text-red-400 opacity-0 group-hover:opacity-100 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all"
          title="حذف نهائي"
        >
          <Trash2 size={16} />
        </button>
      </div>
    );
  };

  // --- Views ---
  const HomeView = () => (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
      <section
        className={`mb-6 p-5 rounded-2xl ${currentTheme.card} border ${currentTheme.border} shadow-sm flex items-center justify-between`}
      >
        <div>
          <h2 className="text-lg font-bold mb-1">إنجاز اليوم</h2>
          <p className="text-sm opacity-70">
            أنجزت {completedTasksCount} من أصل {totalTasksCount} مهام
          </p>
        </div>
        <div className="relative w-16 h-16 flex items-center justify-center">
          <svg
            className="w-full h-full transform -rotate-90"
            viewBox="0 0 36 36"
          >
            <path
              className={`${
                theme === "deep" ? "text-gray-700" : "text-gray-200"
              }`}
              strokeWidth="3"
              stroke="currentColor"
              fill="none"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            />
            <path
              className={`${
                currentTheme.accentText === "text-white" ||
                currentTheme.accentText === "text-[#FDFBF7]"
                  ? "text-blue-500"
                  : currentTheme.highlight
              }`}
              strokeDasharray={`${todayProgressPercent}, 100`}
              strokeWidth="3"
              strokeLinecap="round"
              stroke="currentColor"
              fill="none"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              style={{ transition: "stroke-dasharray 1s ease-out" }}
            />
          </svg>
          <div className="absolute font-bold text-sm">
            {todayProgressPercent}%
          </div>
        </div>
      </section>

      <section className="mb-8">
        <h2 className="text-sm font-semibold mb-3 opacity-80">توازن الجوانب</h2>
        <div className="grid grid-cols-4 gap-3">
          {categories.map((aspect, idx) => {
            const catTasks = todayTasks.filter((t) => t.category === aspect.id);
            const progress =
              catTasks.length > 0
                ? (catTasks.filter((t) => t.completed).length /
                    catTasks.length) *
                  100
                : 0;
            return (
              <div
                key={idx}
                className={`flex flex-col items-center p-3 rounded-xl ${currentTheme.card} border ${currentTheme.border}`}
              >
                <aspect.icon size={18} className={`mb-2 ${aspect.color}`} />
                <div className="w-full bg-gray-200 rounded-full h-1 mb-1 dark:bg-gray-700 overflow-hidden">
                  <div
                    className={`h-1 rounded-full ${aspect.bg} transition-all duration-1000`}
                    style={{ width: `${progress}%` }}
                  ></div>
                </div>
                <span className="text-[10px] opacity-70">{aspect.id}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <div className="flex justify-between items-end mb-4">
          <h2 className="text-lg font-semibold opacity-90">التركيز الحالي</h2>
          <span
            onClick={() => setActiveTab("tasks")}
            className="text-xs opacity-60 cursor-pointer hover:underline flex items-center gap-1"
          >
            عرض الكل <ChevronLeft size={14} />
          </span>
        </div>
        <div className="space-y-3 mb-24">
          {isLoading ? (
            <div className="text-center p-4 opacity-50">
              جاري تحميل بياناتك السحابية...
            </div>
          ) : (
            <>
              {todayTasks
                .filter((t) => !t.completed)
                .slice(0, 3)
                .map((task) => (
                  <TaskItem key={task.id} task={task} />
                ))}
              {todayTasks.filter((t) => !t.completed).length === 0 && (
                <div
                  className={`text-center p-8 rounded-xl border ${currentTheme.border} opacity-70 text-sm`}
                >
                  أنجزت كل مهامك الحالية! ممتاز!
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );

  const TasksView = () => (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 pb-24">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold">كل المهام النشطة</h2>
        <span className="text-xs opacity-50 bg-gray-100 dark:bg-gray-800 px-2 py-1 rounded">
          اسحب للترتيب
        </span>
      </div>
      <div className="space-y-3">
        {todayTasks.map((task) => (
          <TaskItem key={task.id} task={task} />
        ))}
        {todayTasks.length === 0 && !isLoading && (
          <div className="text-center opacity-50 mt-10">
            لا توجد مهام حالياً.
          </div>
        )}
      </div>
    </div>
  );

  const HistoryView = () => (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 pb-24">
      <h2 className="text-2xl font-bold mb-6">السجل الفعلي</h2>
      {historyData.length === 0 ? (
        <div className="text-center opacity-50 mt-20">
          <History size={48} className="mx-auto mb-4 opacity-30" />
          <p>سجلك نظيف وجاهز! رح تبدأ الأيام تظهر هنا بمجرد إضافتك للمهام.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {historyData.map((day, idx) => (
            <div
              key={idx}
              className={`p-4 rounded-xl ${currentTheme.card} border ${currentTheme.border} transition-all hover:shadow-sm`}
            >
              <div className="flex justify-between items-center mb-3">
                <h4 className="font-semibold text-sm">{day.dateStr}</h4>
                <div className="text-right">
                  <span
                    className={`text-lg font-bold ${
                      day.percentage >= 80
                        ? "text-green-500"
                        : day.percentage >= 50
                        ? "text-yellow-500"
                        : "text-red-500"
                    }`}
                  >
                    {day.percentage}%
                  </span>
                  <p className="text-[10px] opacity-60">
                    أُنجز {day.completed} من {day.total}
                  </p>
                </div>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5 dark:bg-gray-800">
                <div
                  className={`h-1.5 rounded-full ${
                    day.percentage >= 80
                      ? "bg-green-500"
                      : day.percentage >= 50
                      ? "bg-yellow-500"
                      : "bg-red-500"
                  }`}
                  style={{ width: `${day.percentage}%` }}
                ></div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div
      dir="rtl"
      className={`min-h-screen ${currentTheme.bg} ${currentTheme.text} font-sans transition-colors duration-500 ease-in-out relative flex justify-center overflow-x-hidden`}
    >
      <div className="w-full max-w-md relative flex flex-col h-screen">
        <div className="flex-1 overflow-y-auto p-6 scrollbar-hide">
          <header className="flex justify-between items-center mb-8 mt-2">
            <div>
              <h1 className="text-4xl font-black tracking-tight font-serif bg-clip-text text-transparent bg-gradient-to-br from-current to-gray-400">
                نُسُق
              </h1>
              <p className="opacity-60 text-xs mt-1 tracking-wide">
                {new Intl.DateTimeFormat("ar-OM", {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                }).format(new Date())}
              </p>
            </div>
            <div className="flex gap-1 bg-black/5 dark:bg-white/10 p-1 rounded-full">
              <button
                onClick={() => setTheme("executive")}
                className={`p-2 rounded-full ${
                  theme === "executive"
                    ? "bg-[#1A2E44] text-[#FDFBF7] shadow-sm"
                    : "opacity-50"
                } transition-all`}
              >
                <Coffee size={14} />
              </button>
              <button
                onClick={() => setTheme("nature")}
                className={`p-2 rounded-full ${
                  theme === "nature"
                    ? "bg-[#5B8C6A] text-white shadow-sm"
                    : "opacity-50"
                } transition-all`}
              >
                <Leaf size={14} />
              </button>
              <button
                onClick={() => setTheme("deep")}
                className={`p-2 rounded-full ${
                  theme === "deep"
                    ? "bg-[#D4AF37] text-[#0F1115] shadow-sm"
                    : "opacity-50"
                } transition-all`}
              >
                <Moon size={14} />
              </button>
            </div>
          </header>

          {activeTab === "home" && <HomeView />}
          {activeTab === "tasks" && <TasksView />}
          {activeTab === "history" && <HistoryView />}
          {activeTab === "analytics" && (
            <div className="text-center opacity-50 mt-20 p-4">
              التحليلات بتعتمد على بياناتك الحقيقية، أضف مهام أكثر عشان تظهر
              الرسوم البيانية هنا!
            </div>
          )}
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className={`absolute bottom-24 left-6 w-14 h-14 rounded-full shadow-lg flex items-center justify-center transition-transform hover:scale-105 active:scale-95 z-40 ${currentTheme.accent} ${currentTheme.accentText}`}
        >
          <Plus size={28} />
        </button>

        <nav
          className={`absolute bottom-0 w-full ${currentTheme.navBg} border-t ${currentTheme.border} pb-safe pt-2 px-4 z-30 flex justify-around items-center`}
        >
          {[
            { id: "home", label: "الرئيسية", icon: Home },
            { id: "tasks", label: "مهامي", icon: ListTodo },
            { id: "analytics", label: "تحليلات", icon: BarChart2 },
            { id: "history", label: "السجل", icon: History },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center p-2 transition-all w-16 ${
                activeTab === tab.id
                  ? currentTheme.highlight
                  : "opacity-40 hover:opacity-100"
              }`}
            >
              <tab.icon
                size={20}
                className={
                  activeTab === tab.id
                    ? "mb-1 scale-110 transition-transform"
                    : "mb-1"
                }
              />
              <span className="text-[9px] font-medium">{tab.label}</span>
            </button>
          ))}
        </nav>

        {isAddModalOpen && (
          <div className="absolute inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-sm animate-in fade-in">
            <div
              className={`w-full max-h-[90vh] overflow-y-auto rounded-t-3xl p-6 shadow-2xl animate-in slide-in-from-bottom-full duration-300 ${currentTheme.card} border-t ${currentTheme.border} scrollbar-hide`}
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold">مهمة جديدة</h3>
                <button
                  onClick={() => setIsAddModalOpen(false)}
                  className="p-2 opacity-50 hover:opacity-100"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleAddTask}>
                <input
                  type="text"
                  autoFocus
                  placeholder="ماذا تريد أن تنجز؟"
                  className={`w-full p-4 rounded-xl mb-6 bg-transparent border ${
                    currentTheme.border
                  } focus:outline-none focus:ring-1 ${
                    theme === "nature"
                      ? "focus:ring-green-500"
                      : "focus:ring-blue-500"
                  }`}
                  value={newTask.title}
                  onChange={(e) =>
                    setNewTask({ ...newTask, title: e.target.value })
                  }
                />

                <h4 className="text-sm font-medium mb-3 opacity-80">
                  الجانب الحياتي:
                </h4>
                <div className="flex gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() =>
                        setNewTask({ ...newTask, category: cat.id })
                      }
                      className={`flex items-center gap-2 px-4 py-2 text-sm rounded-full border transition-all whitespace-nowrap ${
                        newTask.category === cat.id
                          ? `${cat.bg} text-white border-transparent`
                          : `${currentTheme.card} ${currentTheme.border} opacity-70`
                      }`}
                    >
                      <cat.icon size={14} /> {cat.id}
                    </button>
                  ))}
                </div>

                <div
                  className={`mb-8 border ${currentTheme.border} rounded-xl overflow-hidden`}
                >
                  <div
                    className="p-4 flex justify-between items-center cursor-pointer"
                    onClick={() =>
                      setNewTask({
                        ...newTask,
                        isRecurring: !newTask.isRecurring,
                      })
                    }
                  >
                    <div className="flex items-center gap-2">
                      <Repeat size={18} className="opacity-70" />{" "}
                      <span className="font-medium text-sm">مهمة متكررة؟</span>
                    </div>
                    <div
                      className={`w-10 h-6 rounded-full p-1 flex items-center transition-colors duration-300 ${
                        newTask.isRecurring
                          ? "bg-green-500"
                          : "bg-gray-300 dark:bg-gray-700"
                      }`}
                    >
                      <div
                        className={`bg-white w-4 h-4 rounded-full shadow-sm transform transition-transform duration-300 ${
                          newTask.isRecurring
                            ? "-translate-x-4"
                            : "translate-x-0"
                        }`}
                      ></div>
                    </div>
                  </div>

                  {newTask.isRecurring && (
                    <div className="p-4 bg-black/5 dark:bg-white/5 border-t border-inherit space-y-4">
                      <div className="flex bg-white dark:bg-gray-800 rounded-lg p-1 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            setNewTask({
                              ...newTask,
                              recurringType: "interval",
                            })
                          }
                          className={`flex-1 py-2 rounded-md transition-all ${
                            newTask.recurringType === "interval"
                              ? "bg-blue-100 text-blue-600 font-bold"
                              : "opacity-60"
                          }`}
                        >
                          دوري
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setNewTask({ ...newTask, recurringType: "days" })
                          }
                          className={`flex-1 py-2 rounded-md transition-all ${
                            newTask.recurringType === "days"
                              ? "bg-blue-100 text-blue-600 font-bold"
                              : "opacity-60"
                          }`}
                        >
                          أيام محددة
                        </button>
                      </div>

                      {newTask.recurringType === "interval" && (
                        <div className="flex items-center gap-3 animate-in fade-in">
                          <span className="text-sm opacity-80">تتكرر كل</span>
                          <input
                            type="number"
                            min="1"
                            value={newTask.intervalValue}
                            onChange={(e) =>
                              setNewTask({
                                ...newTask,
                                intervalValue: e.target.value,
                              })
                            }
                            className="w-16 p-2 text-center rounded-lg bg-white dark:bg-gray-800 border-none outline-none"
                          />
                          <select
                            value={newTask.intervalUnit}
                            onChange={(e) =>
                              setNewTask({
                                ...newTask,
                                intervalUnit: e.target.value,
                              })
                            }
                            className="p-2 rounded-lg bg-white dark:bg-gray-800 border-none outline-none text-sm"
                          >
                            <option value="يوم">أيام</option>
                            <option value="أسبوع">أسابيع</option>
                            <option value="شهر">أشهر</option>
                          </select>
                        </div>
                      )}

                      {newTask.recurringType === "days" && (
                        <div className="animate-in fade-in">
                          <p className="text-xs opacity-70 mb-2">
                            اختر الأيام التي تتكرر فيها المهمة:
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {weekDays.map((day) => (
                              <button
                                key={day}
                                type="button"
                                onClick={() => toggleDaySelection(day)}
                                className={`px-3 py-1.5 text-xs rounded-full border transition-all ${
                                  newTask.selectedDays.includes(day)
                                    ? "bg-blue-500 text-white border-transparent shadow-sm"
                                    : "bg-transparent border-gray-300 dark:border-gray-600 opacity-70 hover:opacity-100"
                                }`}
                              >
                                {day}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="pt-2 border-t border-gray-200 dark:border-gray-700">
                        <p className="text-xs font-medium opacity-80 mb-2">
                          متى تتوقف هذه المهمة؟
                        </p>
                        <select
                          value={newTask.repeatEndType}
                          onChange={(e) =>
                            setNewTask({
                              ...newTask,
                              repeatEndType: e.target.value,
                            })
                          }
                          className="w-full p-2 mb-3 rounded-lg bg-white dark:bg-gray-800 border-none outline-none text-sm"
                        >
                          <option value="never">بدون توقف (مستمرة)</option>
                          <option value="count">بعد عدد محدد من المرات</option>
                          <option value="date">في تاريخ محدد</option>
                        </select>
                        {newTask.repeatEndType === "count" && (
                          <div className="flex items-center gap-2 animate-in fade-in">
                            <span className="text-xs opacity-70">
                              تتوقف بعد:
                            </span>
                            <input
                              type="number"
                              min="1"
                              value={newTask.repeatCount}
                              onChange={(e) =>
                                setNewTask({
                                  ...newTask,
                                  repeatCount: e.target.value,
                                })
                              }
                              className="w-16 p-1 text-center rounded bg-white dark:bg-gray-800 text-sm"
                            />
                            <span className="text-xs opacity-70">مرات</span>
                          </div>
                        )}
                        {newTask.repeatEndType === "date" && (
                          <div className="flex items-center gap-2 animate-in fade-in">
                            <span className="text-xs opacity-70">
                              تتوقف في:
                            </span>
                            <input
                              type="date"
                              value={newTask.repeatEndDate}
                              onChange={(e) =>
                                setNewTask({
                                  ...newTask,
                                  repeatEndDate: e.target.value,
                                })
                              }
                              className="p-1 rounded bg-white dark:bg-gray-800 text-sm"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={isLoading || !user}
                  className={`w-full py-4 rounded-xl font-bold transition-all active:scale-[0.98] ${currentTheme.accent} ${currentTheme.accentText} disabled:opacity-50`}
                >
                  {isLoading ? "جاري الاتصال..." : "إضافة المهمة"}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
