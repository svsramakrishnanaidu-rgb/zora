/** Ruby harness source for the Ruby native tasks. Runs all cases in one process. */
export const RB_HARNESS = `require 'json'
require 'stringio'
load File.join(__dir__, 'learner.rb')
task = ARGV[0]
cases = JSON.parse(STDIN.read)
def decode(v)
  case v
  when Hash
    v.each_with_object({}) do |(k, val), h|
      key = if k.start_with?('s:') then k[2..].to_sym
            elsif k.start_with?('n:') then k[2..].to_i
            else k end
      h[key] = decode(val)
    end
  when Array then v.map { |x| decode(x) }
  else v
  end
end
def fmt_arr(a)
  '[' + a.map(&:to_s).join(',') + ']'
end
def need(name)
  raise "method '\#{name}' is missing" unless respond_to?(name, true)
  name
end
def run(op, args)
  case op
  when 'RB-041' then send(need('solve'), args[0]).to_s
  when 'RB-042' then send(need('solve'), args[0])
  when 'RB-043'
    r = send(need('solve'), args[0])
    r.nil? ? 'nil' : (r == '' ? 'empty text' : r.to_s)
  when 'RB-044' then send(need('solve'), args[0]).to_s
  when 'RB-045' then fmt_arr(send(need('solve'), args[0]))
  when 'RB-046' then fmt_arr(send(need('solve'), args[0]))
  when 'RB-047' then fmt_arr(send(need('solve'), args[0]))
  when 'RB-048' then send(need('solve'), args[0]).to_s
  when 'RB-049' then send(need('solve'), args[0]).to_s
  when 'RB-050' then fmt_arr(send(need('solve'), args[0]))
  when 'RB-051'
    f = need('price')
    args[1].nil? ? send(f, fee: args[0]).to_s : send(f, fee: args[0], count: args[1]).to_s
  when 'RB-052' then fmt_arr(send(need('solve'), args[0]))
  when 'RB-053' then fmt_arr(send(need('solve'), args[0]))
  when 'RB-054'
    raise 'class Workshop is missing' unless defined?(Workshop)
    w = Workshop.new(args[0])
    args[1].times { w.book }
    w.available.to_s
  when 'RB-055'
    k = args[0] == 'A' ? A : B
    k.new.label(args[1]).to_s
  when 'RB-056' then send(need('solve'), args[0]).to_s
  when 'RB-057' then send(need('solve'), args[0]).to_s
  when 'RB-058' then fmt_arr(send(need('solve'), args[0]))
  when 'RB-059' then send(need('solve'), args[0]).to_s
  when 'RB-060' then send(need('solve'), args[0]).to_s
  else raise 'no Ruby harness case'
  end
end
out = []
cases.each do |c|
  begin
    out << { ok: true, value: run(task, decode(c['args'])).to_s }
  rescue Exception => e
    out << { ok: false, error: e.message.to_s }
  end
end
puts '__ZORA_NATIVE__' + JSON.generate(out)
`;
