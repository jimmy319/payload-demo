'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import React, { useState } from 'react'
import { ChevronDown, Menu, X } from 'lucide-react'

import { cn } from '@/utilities/ui'
import type { CategoryTreeNode } from './types'

type Props = {
  tree: CategoryTreeNode[]
}

const isActive = (pathname: string, node: CategoryTreeNode): boolean => {
  if (pathname === node.href || pathname.startsWith(node.href + '/')) return true
  return node.children.some((c) => pathname === c.href || pathname.startsWith(c.href + '/'))
}

export const CategoryNavClient: React.FC<Props> = ({ tree }) => {
  const pathname = usePathname()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const toggleExpanded = (id: string) =>
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }))

  return (
    <nav
      aria-label="Categories"
      className="border-b border-border bg-background"
      data-testid="category-nav"
    >
      <div className="container">
        {/* Desktop */}
        <ul className="hidden md:flex gap-6 py-3">
          {tree.map((parent) => {
            const active = isActive(pathname, parent)
            const hasChildren = parent.children.length > 0
            return (
              <li key={parent.id} className="relative group">
                <Link
                  href={parent.href}
                  className={cn(
                    'inline-flex items-center gap-1 text-sm hover:text-primary',
                    active && 'text-primary font-medium',
                  )}
                >
                  {parent.title}
                  {hasChildren && <ChevronDown className="w-3 h-3" aria-hidden />}
                </Link>
                {hasChildren && (
                  <ul
                    className={cn(
                      'absolute left-0 top-full mt-0 min-w-[12rem] bg-background border border-border rounded-md shadow-md',
                      'opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-opacity',
                      'z-30',
                    )}
                  >
                    {parent.children.map((child) => (
                      <li key={child.id}>
                        <Link
                          href={child.href}
                          className="block px-3 py-2 text-sm hover:bg-muted"
                        >
                          {child.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>

        {/* Mobile */}
        <div className="md:hidden py-2">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-expanded={drawerOpen}
            aria-controls="category-nav-drawer"
            className="inline-flex items-center gap-2 text-sm"
          >
            {drawerOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            Categories
          </button>
          {drawerOpen && (
            <ul id="category-nav-drawer" className="mt-2 border-t border-border">
              {tree.map((parent) => {
                const hasChildren = parent.children.length > 0
                const isOpen = !!expanded[parent.id]
                return (
                  <li key={parent.id} className="border-b border-border">
                    <div className="flex items-stretch">
                      <Link
                        href={parent.href}
                        className="flex-1 py-3 text-sm"
                        onClick={() => setDrawerOpen(false)}
                      >
                        {parent.title}
                      </Link>
                      {hasChildren && (
                        <button
                          type="button"
                          onClick={() => toggleExpanded(parent.id)}
                          aria-expanded={isOpen}
                          aria-label={`Toggle ${parent.title} children`}
                          className="px-3"
                        >
                          <ChevronDown
                            className={cn(
                              'w-4 h-4 transition-transform',
                              isOpen && 'rotate-180',
                            )}
                          />
                        </button>
                      )}
                    </div>
                    {hasChildren && isOpen && (
                      <ul className="pb-2 pl-4">
                        {parent.children.map((child) => (
                          <li key={child.id}>
                            <Link
                              href={child.href}
                              className="block py-2 text-sm"
                              onClick={() => setDrawerOpen(false)}
                            >
                              {child.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>
    </nav>
  )
}
