import React, { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Circle, Clock, AlertCircle, Calendar, Plus, MoreVertical } from 'lucide-react';
import { Task } from '../../types';

export default function TasksTab() {
  const [tasks, setTasks] = useState<Task[]>([
    { id: '1', title: 'Submit Gymshark draft', dueDate: 'Today', priority: 'high', status: 'pending' },
    { id: '2', title: 'Sign Sephora contract', dueDate: 'Tomorrow', priority: 'high', status: 'pending' },
    { id: '3', title: 'Review Q3 strategy with Shayne', dueDate: 'Next Week', priority: 'medium', status: 'pending' },
    { id: '4', title: 'Update Media Kit', dueDate: 'Next Week', priority: 'low', status: 'completed' },
  ]);

  const toggleTask = (id: string) => {
    setTasks(tasks.map(t => t.id === id ? { ...t, status: t.status === 'completed' ? 'pending' : 'completed' } : t));
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-8 relative z-10">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-white mb-2">Action Plan</h2>
          <p className="text-slate-400">Manage your upcoming deliverables and tasks.</p>
        </div>
        <button className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold rounded-xl transition-colors flex items-center gap-2 shadow-[0_0_20px_rgba(79,70,229,0.3)]">
          <Plus className="w-4 h-4" /> New Task
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          {tasks.map((task) => (
            <div 
              key={task.id} 
              className={`flex items-center justify-between p-5 rounded-2xl border backdrop-blur-xl transition-all ${task.status === 'completed' ? 'bg-white/5 border-white/5 opacity-50' : 'bg-white/10 border-white/10 hover:bg-white/15'}`}
            >
              <div className="flex items-center gap-4">
                <button onClick={() => toggleTask(task.id)} className="text-slate-400 hover:text-indigo-400 transition-colors">
                  {task.status === 'completed' ? <CheckCircle2 className="w-6 h-6 text-emerald-400" /> : <Circle className="w-6 h-6" />}
                </button>
                <div>
                  <h4 className={`text-base font-bold ${task.status === 'completed' ? 'text-slate-400 line-through' : 'text-white'}`}>{task.title}</h4>
                  <div className="flex items-center gap-4 mt-1">
                    <span className="flex items-center gap-1 text-xs text-slate-400">
                      <Calendar className="w-3 h-3" /> {task.dueDate}
                    </span>
                    <span className={`text-xs font-bold uppercase tracking-wider ${task.priority === 'high' ? 'text-rose-400' : task.priority === 'medium' ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {task.priority} Priority
                    </span>
                  </div>
                </div>
              </div>
              <button className="p-2 text-slate-400 hover:text-white transition-colors">
                <MoreVertical className="w-5 h-5" />
              </button>
            </div>
          ))}
        </div>

        <div className="space-y-6">
          <div className="bg-white/5 border border-white/10 rounded-[2rem] p-8 backdrop-blur-xl">
            <h3 className="text-lg font-bold text-white mb-6">Task Summary</h3>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Total Tasks</span>
                <span className="text-white font-bold">{tasks.length}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Completed</span>
                <span className="text-emerald-400 font-bold">{tasks.filter(t => t.status === 'completed').length}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Pending</span>
                <span className="text-amber-400 font-bold">{tasks.filter(t => t.status === 'pending').length}</span>
              </div>
            </div>
            <div className="mt-6 pt-6 border-t border-white/10">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-white font-medium">Progress</span>
                <span className="text-indigo-400 font-bold">{Math.round((tasks.filter(t => t.status === 'completed').length / tasks.length) * 100)}%</span>
              </div>
              <div className="w-full h-2 bg-white/5 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-indigo-500 rounded-full transition-all duration-500" 
                  style={{ width: `${(tasks.filter(t => t.status === 'completed').length / tasks.length) * 100}%` }} 
                />
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-indigo-600/20 to-purple-600/20 border border-indigo-500/30 rounded-[2rem] p-8 backdrop-blur-xl">
            <h3 className="text-lg font-bold text-white mb-2 flex items-center gap-2">
              <Clock className="w-5 h-5 text-indigo-400" /> Upcoming Deadline
            </h3>
            <p className="text-slate-300 text-sm mb-4">You have a draft due for Gymshark by 5:00 PM today.</p>
            <button className="w-full py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold rounded-xl transition-colors">
              Submit Draft
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
